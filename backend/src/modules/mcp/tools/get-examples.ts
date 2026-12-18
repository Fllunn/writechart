// Инструмент get_examples: стартовый пример и шаблоны сайта для языка.
import type { CallToolResult } from "@modelcontextprotocol/server";
import { languageTemplates, openingTitle, sampleDocuments } from "@writechart/core/sample-code";
import { z } from "zod";
import { languages } from "./build-flowchart.ts";

export const getExamplesInput = z.object({
  language: z
    .enum(languages)
    .default("python")
    .describe("Язык примеров: python, pascal, cpp (C++) или csharp (C#)."),
});

export const getExamplesDescription =
  "Примеры кода, которые Writechart понимает: стартовый пример сайта и шаблоны для выбранного языка. Подходят как образец для build_flowchart.";

export function getExamplesResult({ language }: z.infer<typeof getExamplesInput>): CallToolResult {
  const examples = [
    { title: openingTitle, code: sampleDocuments[language] },
    ...languageTemplates[language].map(({ title, code }) => ({ title, code })),
  ];
  const text = examples
    .map(({ title, code }) => `## ${title}\n\n\`\`\`${language}\n${code.trimEnd()}\n\`\`\``)
    .join("\n\n");
  return { content: [{ type: "text", text }] };
}
