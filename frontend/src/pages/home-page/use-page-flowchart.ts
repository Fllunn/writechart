import { useMemo } from "react";
import type { FlowchartLanguage } from "@/features/flowchart/engine/flowchart-protocol";
import { useFlowchart } from "@/features/flowchart/engine/use-flowchart";
import type { Settings } from "@/features/settings/settings-model";

/** Схема активного языка с параметрами из настроек и строки ошибок для поля кода. */
export function usePageFlowchart(language: FlowchartLanguage, code: string, settings: Settings) {
  const { comments, splitSheets, appearance } = settings;
  const flowchart = useFlowchart(code, {
    language,
    // Комментарии C# ядро не разбирает: галочка для него недоступна.
    comments: language !== "csharp" && comments,
    splitSheets,
    appearance: appearance.preset === "custom" ? appearance.custom : undefined,
  });
  const { errors } = flowchart;
  const errorLines = useMemo(
    () => new Set(errors.flatMap((error) => (error.line === undefined ? [] : [error.line]))),
    [errors],
  );
  return { ...flowchart, errorLines };
}
