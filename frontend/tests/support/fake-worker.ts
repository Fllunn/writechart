// Воркер схемы, которым управляет тест: в jsdom нет Web Worker.
import { act } from "@testing-library/react";
import { vi } from "vitest";
import type {
  FlowchartInit,
  FlowchartRequest,
  FlowchartResponse,
  FlowchartWorkerRequest,
} from "@/features/flowchart/engine/flowchart-protocol";

/** Запоминает сообщения страницы и отвечает, когда скажет тест. */
export class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: { data: FlowchartResponse }) => void) | null = null;
  onerror: (() => void) | null = null;
  /** Все сообщения по порядку, включая `init`. */
  messages: FlowchartWorkerRequest[] = [];
  terminated = false;

  constructor() {
    FakeWorker.instances.push(this);
  }

  /** Первое сообщение: язык воркера. */
  get init(): FlowchartInit | undefined {
    return this.messages.find((message) => message.type === "init");
  }

  /** Запросы на построение схемы. */
  get requests(): FlowchartRequest[] {
    return this.messages.filter((message) => message.type === "build");
  }

  /** Код из запросов на построение. */
  get codes(): string[] {
    return this.requests.map((request) => request.code);
  }

  postMessage(message: FlowchartWorkerRequest) {
    this.messages.push(message);
  }

  terminate() {
    this.terminated = true;
  }

  reply(data: FlowchartResponse) {
    act(() => this.onmessage?.({ data }));
  }
}

/** Подменяет `Worker` на {@link FakeWorker}; снимать — `vi.unstubAllGlobals()`. */
export function stubWorker() {
  FakeWorker.instances = [];
  vi.stubGlobal("Worker", FakeWorker);
}

/** Последний созданный воркер. */
export function lastWorker(): FakeWorker {
  const worker = FakeWorker.instances.at(-1);
  if (!worker) throw new Error("воркер не создан");
  return worker;
}

/** Лист схемы с текстом внутри SVG. */
export const textSheet = (text: string) => ({
  svg: `<svg width="100mm" height="100mm" viewBox="0 0 100 100"><text>${text}</text></svg>`,
  width: 100,
  height: 100,
});

/** Последний воркер загрузил грамматику. */
export const replyReady = () => lastWorker().reply({ type: "ready" });

/** Последний воркер построил схему без ошибок. */
export const replyResult = (sheets = [textSheet("схема")]) =>
  lastWorker().reply({ type: "result", sheets, warnings: [], errors: [] });
