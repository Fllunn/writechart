import { act, renderHook } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type {
  FlowchartLanguage,
  FlowchartResponse,
  FlowchartWorkerRequest,
} from "./flowchart-protocol";
import { flowchartTimeoutMs, useFlowchart } from "./use-flowchart";

const sheet = { svg: "<svg/>", width: 100, height: 100 };
const draft = {
  code: "x = 1",
  comments: false,
  splitSheets: false,
  language: "python" as FlowchartLanguage,
};

class DrawioWorker {
  static current: DrawioWorker;
  onmessage: ((event: { data: FlowchartResponse }) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: FlowchartWorkerRequest[] = [];

  constructor() {
    DrawioWorker.current = this;
  }

  postMessage(message: FlowchartWorkerRequest) {
    this.sent.push(message);
  }

  terminate() {}

  reply(data: FlowchartResponse) {
    act(() => this.onmessage?.({ data }));
  }

  build() {
    this.reply({ type: "ready" });
    this.reply({ type: "result", sheets: [sheet], warnings: [], errors: [], revision: 1 });
  }

  exportRequest() {
    const message = this.sent.at(-1);
    if (message?.type !== "export-drawio") throw new Error("Ожидается запрос .drawio");
    return message;
  }

  exportReply(request: ReturnType<DrawioWorker["exportRequest"]>, xml: string | null) {
    this.reply({ ...request, type: "drawio", xml });
  }
}

beforeEach(() => {
  vi.stubGlobal("Worker", DrawioWorker);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("запрашивает XML только по действию для принятой ревизии", async () => {
  const { result } = renderHook(() => useFlowchart(draft.code));
  expect(result.current.exportDrawio).toBeNull();
  const worker = DrawioWorker.current;
  worker.build();
  expect(worker.sent.map(({ type }) => type)).toEqual(["init", "build"]);
  const download = result.current.exportDrawio?.();
  const request = worker.exportRequest();
  expect(request.revision).toBe(1);
  worker.exportReply(request, "<mxfile/>");
  await expect(download).resolves.toBe("<mxfile/>");
});

test.each([
  ["код", { code: "x = 2" }],
  ["комментарии", { comments: true }],
  ["разбиение", { splitSheets: true }],
  ["язык", { language: "pascal" as const }],
])("отменяет экспорт при изменении %s", async (_, changes) => {
  const { result, rerender } = renderHook(
    (options: typeof draft) => useFlowchart(options.code, options),
    { initialProps: draft },
  );
  const first = DrawioWorker.current;
  first.build();
  const download = result.current.exportDrawio?.();
  const request = first.exportRequest();

  rerender({ ...draft, ...changes });
  expect(result.current.exportDrawio).toBeNull();
  first.exportReply(request, "<mxfile/>");
  await expect(download).resolves.toBeNull();

  const active = DrawioWorker.current;
  active.reply({ type: "ready" });
  active.reply({ type: "result", sheets: [sheet], warnings: [], errors: [], revision: 2 });
  expect(result.current.exportDrawio).toBeTypeOf("function");
});

test("ошибка воркера во время экспорта оставляет схему и возможность повтора", async () => {
  const { result } = renderHook(() => useFlowchart(draft.code));
  const worker = DrawioWorker.current;
  worker.build();
  const failed = expect(result.current.exportDrawio?.()).rejects.toThrow(".drawio");
  act(() => worker.onerror?.());
  await failed;
  expect(result.current).toMatchObject({ sheets: [sheet], stale: false, errors: [] });
  expect(result.current.exportDrawio).toBeNull();

  const replacement = DrawioWorker.current;
  expect(replacement).not.toBe(worker);
  replacement.build();
  const retry = result.current.exportDrawio?.();
  replacement.exportReply(replacement.exportRequest(), "<mxfile/>");
  await expect(retry).resolves.toBe("<mxfile/>");
});

test("поздний ответ после таймаута не завершает новый запрос той же ревизии", async () => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useFlowchart(draft.code));
  const worker = DrawioWorker.current;
  worker.build();
  const failed = expect(result.current.exportDrawio?.()).rejects.toThrow(".drawio");
  const expired = worker.exportRequest();
  act(() => {
    vi.advanceTimersByTime(flowchartTimeoutMs);
  });
  await failed;

  const replacement = DrawioWorker.current;
  replacement.build();
  const retry = result.current.exportDrawio?.();
  const current = replacement.exportRequest();
  worker.exportReply(expired, "<mxfile>прежний</mxfile>");
  replacement.exportReply(current, "<mxfile>актуальный</mxfile>");
  await expect(retry).resolves.toBe("<mxfile>актуальный</mxfile>");
});

test("ошибка сериализации позволяет повторно экспортировать тот же чертёж", async () => {
  const { result } = renderHook(() => useFlowchart(draft.code));
  const worker = DrawioWorker.current;
  worker.build();
  const failed = expect(result.current.exportDrawio?.()).rejects.toThrow(".drawio");
  worker.exportReply(worker.exportRequest(), null);
  await failed;

  const retry = result.current.exportDrawio?.();
  worker.exportReply(worker.exportRequest(), "<mxfile/>");
  expect(DrawioWorker.current).toBe(worker);
  await expect(retry).resolves.toBe("<mxfile/>");
});

test("ответ отбрасывается сразу после отображения нового ввода", async () => {
  let delayed: FlowchartResponse | undefined;
  const { result, rerender } = renderHook(
    ({ code }) => {
      const state = useFlowchart(code);
      useLayoutEffect(() => {
        if (delayed) DrawioWorker.current.onmessage?.({ data: delayed });
      }, [code]);
      return state;
    },
    { initialProps: { code: draft.code } },
  );
  const worker = DrawioWorker.current;
  worker.build();
  const download = result.current.exportDrawio?.();
  delayed = { ...worker.exportRequest(), type: "drawio", xml: "<mxfile/>" };
  rerender({ code: "x = 2" });
  await expect(download).resolves.toBeNull();
});
