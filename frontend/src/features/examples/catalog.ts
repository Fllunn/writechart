// Примеры по языкам из ядра (design, решение 4).
import type { FlowchartOptions } from "@writechart/core/flowchart";
import { sampleDocuments, starterTemplates } from "@writechart/core/sample-code";

export type ExampleLanguage = NonNullable<FlowchartOptions["language"]>;

export interface Example {
  readonly id: string;
  /** Подпись в меню. */
  readonly label: string;
  /** Название схемы после загрузки; пустое — «Блок-схема». */
  readonly title: string;
  readonly code: string;
}

/** Пример, с которым открывается поле языка: в меню «Пример», название схемы — «Блок-схема». */
export const openingExample = (language: ExampleLanguage): Example => ({
  id: "opening",
  label: "Пример",
  title: "",
  code: sampleDocuments[language],
});

/** Примеры языка: пример при открытии, для Python — ещё шаблоны. */
export function examplesOf(language: ExampleLanguage): readonly Example[] {
  const templates =
    language === "python"
      ? starterTemplates.map(({ id, title, code }) => ({ id, label: title, title, code }))
      : [];
  return [openingExample(language), ...templates];
}

export const initialTexts: Readonly<Record<ExampleLanguage, string>> = sampleDocuments;
