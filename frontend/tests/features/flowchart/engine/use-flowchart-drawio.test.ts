import { act, renderHook } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type {
  FlowchartLanguage,
  FlowchartResponse,
} from "@/features/flowchart/engine/flowchart-protocol";
import { flowchartTimeoutMs, useFlowchart } from "@/features/flowchart/engine/use-flowchart";
import { type FakeWorker, lastWorker, stubWorker } from "../../../support/fake-worker";

const sheet = { svg: "<svg/>", width: 100, height: 100 };
const draft = {
  code: "x = 1",
  comments: false,
  splitSheets: false,
  language: "python" as FlowchartLanguage,
};

/** Воркер загрузился и построил схему ревизии 1. */
const build = (worker: FakeWorker) => {
  worker.reply({ type: "ready" });
  worker.reply({ type: "result", sheets: [sheet], warnings: [], errors: [], revision: 1 });
};

const exportRequest = (worker: FakeWorker) => {
  const message = worker.messages.at(-1);
  if (message?.type !== "export-drawio") throw new Error("Ожидается запрос .drawio");
  return message;
};

const exportReply = (
  worker: FakeWorker,
  request: ReturnType<typeof exportRequest>,
  xml: string | null,
) => {
  worker.reply({ ...request, type: "drawio", xml });
};

beforeEach(() => {
  stubWorker();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("запрашивает XML только по действию для принятой ревизии", async () => {
  const { result } = renderHook(() => useFlowchart(draft.code));
  expect(result.current.exportDrawio).toBeNull();
  const worker = lastWorker();
  build(worker);
  expect(worker.messages.map(({ type }) => type)).toEqual(["init", "build"]);
  const download = result.current.exportDrawio?.();
  const request = exportRequest(worker);
  expect(request.revision).toBe(1);
  exportReply(worker, request, "<mxfile/>");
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
  const first = lastWorker();
  build(first);
  const download = result.current.exportDrawio?.();
  const request = exportRequest(first);

  rerender({ ...draft, ...changes });
  expect(result.current.exportDrawio).toBeNull();
  exportReply(first, request, "<mxfile/>");
  await expect(download).resolves.toBeNull();

  const active = lastWorker();
  active.reply({ type: "ready" });
  active.reply({ type: "result", sheets: [sheet], warnings: [], errors: [], revision: 2 });
  expect(result.current.exportDrawio).toBeTypeOf("function");
});

test("ошибка воркера во время экспорта оставляет схему и возможность повтора", async () => {
  const { result } = renderHook(() => useFlowchart(draft.code));
  const worker = lastWorker();
  build(worker);
  const failed = expect(result.current.exportDrawio?.()).rejects.toThrow(".drawio");
  act(() => worker.onerror?.());
  await failed;
  expect(result.current).toMatchObject({ sheets: [sheet], stale: false, errors: [] });
  expect(result.current.exportDrawio).toBeNull();

  const replacement = lastWorker();
  expect(replacement).not.toBe(worker);
  build(replacement);
  const retry = result.current.exportDrawio?.();
  exportReply(replacement, exportRequest(replacement), "<mxfile/>");
  await expect(retry).resolves.toBe("<mxfile/>");
});

test("поздний ответ после таймаута не завершает новый запрос той же ревизии", async () => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useFlowchart(draft.code));
  const worker = lastWorker();
  build(worker);
  const failed = expect(result.current.exportDrawio?.()).rejects.toThrow(".drawio");
  const expired = exportRequest(worker);
  act(() => {
    vi.advanceTimersByTime(flowchartTimeoutMs);
  });
  await failed;

  const replacement = lastWorker();
  build(replacement);
  const retry = result.current.exportDrawio?.();
  const current = exportRequest(replacement);
  exportReply(worker, expired, "<mxfile>прежний</mxfile>");
  exportReply(replacement, current, "<mxfile>актуальный</mxfile>");
  await expect(retry).resolves.toBe("<mxfile>актуальный</mxfile>");
});

test("ошибка сериализации позволяет повторно экспортировать тот же чертёж", async () => {
  const { result } = renderHook(() => useFlowchart(draft.code));
  const worker = lastWorker();
  build(worker);
  const failed = expect(result.current.exportDrawio?.()).rejects.toThrow(".drawio");
  exportReply(worker, exportRequest(worker), null);
  await failed;

  const retry = result.current.exportDrawio?.();
  exportReply(worker, exportRequest(worker), "<mxfile/>");
  expect(lastWorker()).toBe(worker);
  await expect(retry).resolves.toBe("<mxfile/>");
});

test("ответ отбрасывается сразу после отображения нового ввода", async () => {
  let delayed: FlowchartResponse | undefined;
  const { result, rerender } = renderHook(
    ({ code }) => {
      const state = useFlowchart(code);
      useLayoutEffect(() => {
        if (delayed) lastWorker().onmessage?.({ data: delayed });
      }, [code]);
      return state;
    },
    { initialProps: { code: draft.code } },
  );
  const worker = lastWorker();
  build(worker);
  const download = result.current.exportDrawio?.();
  delayed = { ...exportRequest(worker), type: "drawio", xml: "<mxfile/>" };
  rerender({ code: "x = 2" });
  await expect(download).resolves.toBeNull();
});
