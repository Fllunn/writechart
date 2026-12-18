// Примеры по языкам из ядра (design, решение 4).
import type { FlowchartOptions } from "@writechart/core/flowchart";
import { sampleDocuments, languageTemplates, openingTitle } from "@writechart/core/sample-code";

export type ExampleLanguage = NonNullable<FlowchartOptions["language"]>;

export interface Example {
  readonly id: string;
  /** Подпись в меню. */
  readonly label: string;
  /** Название схемы после загрузки; пустое — «Блок-схема». */
  readonly title: string;
  readonly code: string;
}

export const openingExample = (language: ExampleLanguage): Example => ({
  id: "opening",
  label: openingTitle,
  title: openingTitle,
  code: sampleDocuments[language],
});

export function examplesOf(language: ExampleLanguage): readonly Example[] {
  return [
    openingExample(language),
    ...languageTemplates[language].map((item) => ({ ...item, label: item.title })),
  ];
}

export const initialTexts: Readonly<Record<ExampleLanguage, string>> = sampleDocuments;
