import type { Diagnostic, FlowchartAppearance, FlowchartSheet } from "@writechart/core/flowchart";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FlowchartClient } from "./flowchart-client";
import type { FlowchartLanguage, FlowchartRequest } from "./flowchart-protocol";
import type { FlowchartSourceBlock } from "./flowchart-source";

export { flowchartTimeoutMs, timeoutMessage } from "./flowchart-client";

interface FlowchartPreview {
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
  readonly sourceBlocks?: readonly FlowchartSourceBlock[];
}

/** Сериализация принятого чертежа. null означает отмену при смене предпросмотра. */
export type ExportDrawio = () => Promise<string | null>;

export interface FlowchartState extends FlowchartPreview {
  readonly pendingBuild?: boolean;
  readonly exportDrawio: ExportDrawio | null;
  readonly updating?: boolean;
}

const initialState: FlowchartState = {
  splitSheets: false,
  preparing: true,
  sheets: null,
  stale: false,
  errors: [],
  warnings: [],
  exportDrawio: null,
};

export interface FlowchartOptions {
  readonly language?: FlowchartLanguage;
  /** Рисовать комментарии `#` из кода; по умолчанию нет. */
  readonly comments?: boolean;
  /** Разбивать схему на листы для отчёта; по умолчанию нет. */
  readonly splitSheets?: boolean;
  readonly appearance?: FlowchartAppearance;
}

/** Схема по коду строится в воркере на каждое изменение кода или параметров. */
export function useFlowchart(code: string, options: FlowchartOptions = {}): FlowchartState {
  const language = options.language ?? "python";
  // Новый выбор языка даёт новое состояние, даже если вернулись к прежнему языку.
  const parser = useMemo(() => ({ language }), [language]);
  const comments = options.comments === true;
  const splitSheets = options.splitSheets === true;
  const { arrows, branchLabels, startLabel, endLabel } = options.appearance ?? {};
  const request = useMemo<FlowchartRequest>(() => {
    const build = { type: "build", code, comments, splitSheets } as const;
    if ([arrows, branchLabels, startLabel, endLabel].every((value) => value === undefined)) {
      return build;
    }
    return { ...build, appearance: { arrows, branchLabels, startLabel, endLabel } };
  }, [code, comments, splitSheets, arrows, branchLabels, startLabel, endLabel]);
  const [state, setState] = useState({
    parser,
    preview: initialState,
    request: null as FlowchartRequest | null,
  });
  const client = useRef<FlowchartClient | null>(null);

  // Отменяем скачивание при смене ввода, до получения следующего сообщения воркера.
  useLayoutEffect(() => {
    client.current?.invalidateDrawio();
  }, [parser, request]);

  useEffect(() => {
    const instance = new FlowchartClient(parser.language, (outcome) =>
      setState((previous) => {
        if (outcome.kind === "export-restarting") {
          return {
            ...previous,
            request: null,
            preview: { ...previous.preview, exportDrawio: null },
          };
        }
        const priorSheets = previous.parser === parser ? previous.preview.sheets : null;
        const preview = outcome.kind === "result" ? outcome.preview : null;
        const drawing = outcome.kind === "result" ? outcome.drawing : null;
        const sheets = preview?.sheets ?? null;
        return {
          parser,
          request: outcome.request,
          preview: {
            splitSheets:
              outcome.kind === "result" && sheets !== null
                ? outcome.splitSheets
                : previous.preview.splitSheets,
            sheets: sheets ?? priorSheets,
            preparing: false,
            stale: sheets === null && priorSheets !== null,
            errors:
              outcome.kind === "failure" ? [{ message: outcome.message }] : outcome.preview.errors,
            warnings: preview?.warnings ?? [],
            sourceBlocks: sheets ? preview?.sourceBlocks : undefined,
            exportDrawio: drawing ? () => instance.exportDrawio(drawing) : null,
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
    client.current?.request(request);
  }, [parser, request]);

  if (state.parser !== parser) return initialState;
  if (state.request === request) return state.preview;
  return {
    ...state.preview,
    pendingBuild: true,
    exportDrawio: null,
    sourceBlocks: undefined,
    updating: state.preview.sheets !== null,
  };
}
