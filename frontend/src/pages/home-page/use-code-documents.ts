import { sampleDocuments } from "@writechart/core/sample-code";
import { useRef, useState } from "react";
import type { CodeEditorHandle } from "@/features/code-editor/code-editor";
import type { EditorCursor } from "@/features/code-editor/editor-cursor";
import type { FlowchartLanguage } from "@/features/flowchart/engine/flowchart-protocol";

const languages: readonly FlowchartLanguage[] = ["python", "pascal", "cpp", "csharp"];

/** Значение из списка «Язык»; незнакомое — Python. */
export const languageOf = (value: string): FlowchartLanguage =>
  languages.find((language) => language === value) ?? "python";

const startCursor: EditorCursor = { line: 1, column: 1, canUndo: false, canRedo: false };

/**
 * Язык, текст активного языка для схемы и курсор поля. Тексты всех языков хранит поле кода,
 * страница держит их копию из `onChange`.
 */
export function useCodeDocuments(initial: FlowchartLanguage = "python") {
  const [language, setLanguage] = useState<FlowchartLanguage>(initial);
  const [drafts, setDrafts] = useState<Record<FlowchartLanguage, string>>(sampleDocuments);
  const [cursor, setCursor] = useState(startCursor);
  const editorRef = useRef<CodeEditorHandle>(null);
  return {
    language,
    selectLanguage: (value: string) => setLanguage(languageOf(value)),
    code: drafts[language],
    changeCode: (code: string) => setDrafts((previous) => ({ ...previous, [language]: code })),
    cursor,
    setCursor,
    editorRef,
  };
}
