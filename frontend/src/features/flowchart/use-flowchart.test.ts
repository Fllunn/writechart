import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type {
  FlowchartInit,
  FlowchartMessage,
  FlowchartRequest,
  FlowchartResponse,
} from "./flowchart-protocol";
import { flowchartTimeoutMs, timeoutMessage, useFlowchart } from "./use-flowchart";

/** Лист ответа ядра; размеры в тесте хука не важны. */
const sheet = (svg: string) => ({ svg, width: 100, height: 100 });

/** Воркер, которым управляет тест: отвечает, когда скажут. */
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: { data: FlowchartResponse }) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];
  requests: FlowchartRequest[] = [];
  terminated = false;
  init: FlowchartInit | undefined;

  constructor() {
    FakeWorker.instances.push(this);
  }

  postMessage(request: FlowchartMessage) {
    if (request.type === "init") {
      this.init = request;
      return;
    }
    this.sent.push(request.code);
    this.requests.push(request);
  }

  terminate() {
    this.terminated = true;
  }

  reply(response: FlowchartResponse) {
    act(() => this.onmessage?.({ data: response }));
  }
}

const lastWorker = () => {
  const worker = FakeWorker.instances.at(-1);
  if (!worker) throw new Error("воркер не создан");
  return worker;
};

beforeEach(() => {
  FakeWorker.instances = [];
  vi.useFakeTimers();
  vi.stubGlobal("Worker", FakeWorker);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useFlowchart", () => {
  test("ожидание первой загрузки не расходует время на построение", () => {
    const { result, rerender } = renderHook(({ code }) => useFlowchart(code), {
      initialProps: { code: "a" },
    });
    const worker = lastWorker();
    expect(worker.init).toEqual({ type: "init", language: "python" });
    expect(result.current.preparing).toBe(true);
    rerender({ code: "b" });
    act(() => {
      vi.advanceTimersByTime(flowchartTimeoutMs + 1);
    });
    expect(result.current.errors).toEqual([]);
    expect(worker.sent).toEqual([]);
    expect(worker.terminated).toBe(false);
    worker.reply({ type: "ready" });
    expect(worker.sent).toEqual(["b"]);
    worker.reply({ type: "result", sheets: [sheet("<svg/>")], warnings: [], errors: [] });
    expect(result.current.preparing).toBe(false);
  });

  test("ошибка после удачной схемы: схема остаётся и устарела; исправление — обычная", () => {
    const { result, rerender } = renderHook(({ code }) => useFlowchart(code), {
      initialProps: { code: "a" },
    });
    const worker = lastWorker();
    worker.reply({ type: "ready" });
    worker.reply({ type: "result", sheets: [sheet("<svg>1</svg>")], warnings: [], errors: [] });
    expect(result.current).toMatchObject({ sheets: [sheet("<svg>1</svg>")], stale: false });

    rerender({ code: "b" });
    worker.reply({
      type: "result",
      sheets: null,
      warnings: [],
      errors: [{ line: 1, message: "Строка 1: ошибка в коде" }],
    });
    expect(result.current).toMatchObject({
      sheets: [sheet("<svg>1</svg>")],
      stale: true,
      errors: [{ line: 1 }],
    });

    rerender({ code: "c" });
    worker.reply({ type: "result", sheets: [sheet("<svg>2</svg>")], warnings: [], errors: [] });
    expect(result.current).toMatchObject({
      sheets: [sheet("<svg>2</svg>")],
      stale: false,
      errors: [],
    });
  });

  test("ошибка с самого начала: схемы нет, есть сообщение", () => {
    const { result } = renderHook(() => useFlowchart("if x"));
    lastWorker().reply({ type: "ready" });
    lastWorker().reply({
      type: "result",
      sheets: null,
      warnings: [],
      errors: [{ line: 1, message: "Строка 1: ошибка в коде" }],
    });
    expect(result.current).toMatchObject({ sheets: null, stale: false, errors: [{ line: 1 }] });
  });

  test("пока воркер занят, уходит только последний код", () => {
    const { rerender } = renderHook(({ code }) => useFlowchart(code), {
      initialProps: { code: "a" },
    });
    const worker = lastWorker();
    worker.reply({ type: "ready" });
    rerender({ code: "b" });
    rerender({ code: "c" });
    worker.reply({ type: "result", sheets: [sheet("<svg/>")], warnings: [], errors: [] });
    expect(worker.sent).toEqual(["a", "c"]);
  });

  test("нет ответа 2 с — воркер остановлен, новый создан, показано сообщение", () => {
    const { result, rerender } = renderHook(({ code }) => useFlowchart(code), {
      initialProps: { code: "a" },
    });
    const first = lastWorker();
    first.reply({ type: "ready" });
    act(() => {
      vi.advanceTimersByTime(flowchartTimeoutMs);
    });
    expect(first.terminated).toBe(true);
    expect(result.current.errors).toEqual([{ message: timeoutMessage }]);
    expect(timeoutMessage).toBe("Построение схемы заняло слишком много времени.");

    const second = lastWorker();
    expect(second).not.toBe(first);
    rerender({ code: "b" });
    second.reply({ type: "ready" });
    expect(second.sent).toEqual(["b"]);
  });

  test("смена флага комментариев перестраивает схему тем же путём, что смена кода", () => {
    const { rerender } = renderHook(({ comments }) => useFlowchart("x = 1  # c", { comments }), {
      initialProps: { comments: false },
    });
    const worker = lastWorker();
    worker.reply({ type: "ready" });
    expect(worker.requests).toEqual([
      { type: "build", code: "x = 1  # c", comments: false, splitSheets: false },
    ]);
    worker.reply({ type: "result", sheets: [sheet("<svg>1</svg>")], warnings: [], errors: [] });
    rerender({ comments: true });
    expect(worker.requests.at(-1)).toEqual({
      type: "build",
      code: "x = 1  # c",
      comments: true,
      splitSheets: false,
    });
  });

  test("без параметров комментарии и разбиение на листы выключены", () => {
    renderHook(() => useFlowchart("a"));
    const worker = lastWorker();
    worker.reply({ type: "ready" });
    expect(worker.requests).toEqual([
      { type: "build", code: "a", comments: false, splitSheets: false },
    ]);
  });

  test("смена флага листов перестраивает схему; листы ответа приходят в состояние", () => {
    const { result, rerender } = renderHook(
      ({ splitSheets }) => useFlowchart("a", { splitSheets }),
      { initialProps: { splitSheets: true } },
    );
    const worker = lastWorker();
    worker.reply({ type: "ready" });
    expect(worker.requests.at(-1)?.splitSheets).toBe(true);
    worker.reply({
      type: "result",
      sheets: [sheet("<svg>1</svg>"), sheet("<svg>2</svg>")],
      warnings: [],
      errors: [],
    });
    expect(result.current.sheets).toHaveLength(2);
    rerender({ splitSheets: false });
    expect(worker.requests.at(-1)?.splitSheets).toBe(false);
  });

  test("новые настройки и код отключают связи и экспорт до принятия актуальной схемы", () => {
    const { result, rerender } = renderHook(
      ({ code, endLabel }) => useFlowchart(code, { appearance: { endLabel } }),
      { initialProps: { code: "x = 1", endLabel: "Конец" } },
    );
    const worker = lastWorker();
    worker.reply({ type: "ready" });
    const sourceBlocks = [{ sheet: 0, id: "x", startLine: 1, endLine: 1 }];
    const preview = { type: "result", sheets: [sheet("<svg/>")], sourceBlocks } as const;
    const reply = (revision: number) =>
      worker.reply({ ...preview, revision, errors: [], warnings: [] });
    reply(1);
    expect(result.current.sourceBlocks).toEqual(sourceBlocks);

    rerender({ code: "x = 1", endLabel: "Стоп" });
    rerender({ code: "x = 2", endLabel: "Готово" });
    expect(result.current).toMatchObject({ updating: true, exportDrawio: null });
    expect(result.current.sourceBlocks).toBeUndefined();
    reply(2);
    expect(result.current.sourceBlocks).toBeUndefined();
    expect(worker.requests.at(-1)).toMatchObject({
      code: "x = 2",
      appearance: { endLabel: "Готово" },
    });
    reply(3);
    expect(result.current.sourceBlocks).toEqual(sourceBlocks);
    expect(result.current.exportDrawio).toEqual(expect.any(Function));
  });
});
