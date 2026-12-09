import type { Diagnostic, FlowchartSheet } from "@writechart/core/flowchart";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  FlowchartInit,
  FlowchartLanguage,
  FlowchartRequest,
  FlowchartResponse,
} from "./flowchart-protocol";

/** Сколько ждать схему, прежде чем остановить воркер (design: таймаут построения). */
export const flowchartTimeoutMs = 2000;

export const timeoutMessage = "Построение схемы заняло слишком много времени.";

export interface FlowchartState {
  /** Режим последнего успешного построения, даже если следующий запрос ещё в работе. */
  readonly splitSheets: boolean;
  /** Редактор ждёт первый результат после запуска парсера. */
  readonly preparing: boolean;
  /** Листы последней удачной схемы (SVG ядра, ещё не очищенные). */
  readonly sheets: readonly FlowchartSheet[] | null;
  /** В текущем коде ошибка: `sheets` — от прежнего кода. */
  readonly stale: boolean;
  readonly errors: readonly Diagnostic[];
  readonly warnings: readonly Diagnostic[];
}

const initialState: FlowchartState = {
  splitSheets: false,
  preparing: true,
  sheets: null,
  stale: false,
  errors: [],
  warnings: [],
};

type Outcome =
  | {
      readonly kind: "result";
      readonly splitSheets: boolean;
      readonly sheets: readonly FlowchartSheet[] | null;
      readonly errors: readonly Diagnostic[];
      readonly warnings: readonly Diagnostic[];
    }
  | { readonly kind: "failure"; readonly message: string };

/**
 * Держит один воркер. Пока он занят, правки не копятся: уходит только последний код.
 * Нет ответа за `flowchartTimeoutMs` — воркер останавливается и заменяется новым.
 */
class FlowchartClient {
  #worker: Worker | undefined;
  #ready = false;
  #busy = false;
  #activeSplitSheets = false;
  #pending: FlowchartRequest | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  readonly #language: FlowchartLanguage;
  readonly #onOutcome: (outcome: Outcome) => void;

  constructor(language: FlowchartLanguage, onOutcome: (outcome: Outcome) => void) {
    this.#language = language;
    this.#onOutcome = onOutcome;
    this.#start();
  }

  request(request: FlowchartRequest): void {
    this.#pending = request;
    this.#flush();
  }

  dispose(): void {
    clearTimeout(this.#timer);
    if (this.#worker) {
      this.#worker.onmessage = null;
      this.#worker.onerror = null;
      this.#worker.terminate();
    }
    this.#worker = undefined;
  }

  #start(): void {
    const worker = new Worker(new URL("./flowchart.worker.ts", import.meta.url), {
      type: "module",
    });
    this.#worker = worker;
    this.#ready = false;
    this.#busy = false;
    worker.onmessage = (event: MessageEvent<FlowchartResponse>) => {
      if (this.#worker === worker) this.#receive(event.data);
    };
    worker.onerror = () => {
      if (this.#worker === worker) {
        this.#onOutcome({ kind: "failure", message: "Не удалось запустить построение схемы" });
      }
    };
    worker.postMessage({ type: "init", language: this.#language } satisfies FlowchartInit);
  }

  #receive(response: FlowchartResponse): void {
    switch (response.type) {
      case "ready":
        this.#ready = true;
        break;
      case "failed":
        this.#onOutcome({
          kind: "failure",
          message: `Не удалось загрузить разбор кода: ${response.message}`,
        });
        return;
      case "result":
        clearTimeout(this.#timer);
        this.#busy = false;
        this.#onOutcome({
          kind: "result",
          splitSheets: this.#activeSplitSheets,
          sheets: response.sheets,
          errors: response.errors,
          warnings: response.warnings,
        });
        break;
    }
    this.#flush();
  }

  #flush(): void {
    if (!this.#worker || !this.#ready || this.#busy || this.#pending === null) return;
    const request = this.#pending;
    this.#pending = null;
    this.#busy = true;
    this.#activeSplitSheets = request.splitSheets;
    this.#worker.postMessage(request);
    this.#timer = setTimeout(() => this.#timeout(), flowchartTimeoutMs);
  }

  #timeout(): void {
    this.dispose();
    this.#onOutcome({ kind: "failure", message: timeoutMessage });
    // Новый воркер возьмёт код, набранный после зависшего.
    this.#start();
  }
}

export interface FlowchartOptions {
  readonly language?: FlowchartLanguage;
  /** Рисовать комментарии `#` из кода; по умолчанию нет. */
  readonly comments?: boolean;
  /** Разбивать схему на листы для отчёта; по умолчанию нет. */
  readonly splitSheets?: boolean;
}

/** Схема по коду: строится в воркере на каждое изменение кода или параметров, код не покидает браузер. */
export function useFlowchart(code: string, options: FlowchartOptions = {}): FlowchartState {
  const language = options.language ?? "python";
  // Новый выбор языка даёт новое состояние, даже если вернулись к прежнему языку.
  const parser = useMemo(() => ({ language }), [language]);
  const comments = options.comments === true;
  const splitSheets = options.splitSheets === true;
  const [state, setState] = useState({ parser, preview: initialState });
  const client = useRef<FlowchartClient | null>(null);

  useEffect(() => {
    const instance = new FlowchartClient(parser.language, (outcome) =>
      setState((previous) => {
        const priorSheets = previous.parser === parser ? previous.preview.sheets : null;
        const sheets = outcome.kind === "result" ? outcome.sheets : null;
        return {
          parser,
          preview: {
            splitSheets:
              outcome.kind === "result" && outcome.sheets !== null
                ? outcome.splitSheets
                : previous.preview.splitSheets,
            sheets: sheets ?? priorSheets,
            preparing: false,
            stale: sheets === null && priorSheets !== null,
            errors: outcome.kind === "failure" ? [{ message: outcome.message }] : outcome.errors,
            warnings: outcome.kind === "failure" ? [] : outcome.warnings,
          },
        };
      }),
    );
    client.current = instance;
    return () => {
      instance.dispose();
      client.current = null;
    };
  }, [parser]);

  useEffect(() => {
    client.current?.request({ type: "build", code, comments, splitSheets });
  }, [parser, code, comments, splitSheets]);

  return state.parser === parser ? state.preview : initialState;
}
