import { useRef, useState } from "react";
import type { CodeEditorHandle } from "@/features/code-editor/code-editor";
import type { FlowchartLanguage } from "@/features/flowchart/engine/flowchart-protocol";
import { sampleDocuments } from "@/features/flowchart/sample-code";

const languages: readonly FlowchartLanguage[] = ["python", "pascal", "cpp", "csharp"];

/** Значение из списка «Язык»; незнакомое — Python. */
export const languageOf = (value: string): FlowchartLanguage =>
  languages.find((language) => language === value) ?? "python";

/**
 * Язык и текст активного языка для схемы. Тексты всех языков хранит поле кода,
 * страница держит их копию из `onChange`.
 */
export function useCodeDocuments() {
  const [language, setLanguage] = useState<FlowchartLanguage>("python");
  const [drafts, setDrafts] = useState<Record<FlowchartLanguage, string>>(sampleDocuments);
  const editor = useRef<CodeEditorHandle>(null);
  return {
    language,
    selectLanguage: (value: string) => setLanguage(languageOf(value)),
    code: drafts[language],
    changeCode: (code: string) => setDrafts((previous) => ({ ...previous, [language]: code })),
    editor,
  };
}
