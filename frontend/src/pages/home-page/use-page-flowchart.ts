import { useMemo } from "react";
import type { ChartState } from "@/features/flowchart/canvas/chart-status";
import type { FlowchartLanguage } from "@/features/flowchart/engine/flowchart-protocol";
import { useFlowchart } from "@/features/flowchart/engine/use-flowchart";
import type { Settings } from "@/features/settings/settings-model";

/** Схема активного языка с параметрами из настроек, строки ошибок и состояние построения. */
export function usePageFlowchart(language: FlowchartLanguage, code: string, settings: Settings) {
  const { comments, splitSheets, appearance } = settings;
  const flowchart = useFlowchart(code, {
    language,
    // Комментарии C# ядро не разбирает: настройка для него недоступна.
    comments: language !== "csharp" && comments,
    splitSheets,
    appearance: appearance.preset === "custom" ? appearance.custom : undefined,
  });
  const { errors, warnings, preparing, updating, stale, sheets } = flowchart;
  const errorLines = useMemo(
    () => new Set(errors.flatMap((error) => (error.line === undefined ? [] : [error.line]))),
    [errors],
  );
  const empty = code.trim() === "";
  let state: ChartState = null;
  if (empty) state = "empty";
  else if (preparing || updating === true) state = "updating";
  else if (errors.length > 0) state = "error";
  else if (warnings.length > 0) state = "warning";
  return {
    ...flowchart,
    errorLines,
    empty,
    state,
    /** Первая строка с ошибкой: к ней ведут «К ошибке» и «Исправить». */
    errorLine: errors.find((error) => error.line !== undefined)?.line ?? 1,
    /** Скачивание: готовая актуальная схема. */
    exportable: !empty && !stale && !preparing && updating !== true && sheets !== null,
  };
}
