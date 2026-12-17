// Каждый пример каждого языка строится без ошибок и предупреждений (спека flowchart-editor,
// «В редакторе доступны учебные шаблоны»).
import { expect, test } from "vitest";
import { flowchart, type FlowchartOptions } from "../src/flowchart.ts";
import { sampleDocuments, starterTemplates } from "../src/sample-code.ts";
import { parseCpp } from "./test-support/parse-cpp.ts";
import { parseCSharp } from "./test-support/parse-csharp.ts";
import { parsePascal } from "./test-support/parse-pascal.ts";
import { parsePython } from "./test-support/parse-python.ts";

type Language = NonNullable<FlowchartOptions["language"]>;

const parsers = {
  python: parsePython,
  pascal: parsePascal,
  cpp: parseCpp,
  csharp: parseCSharp,
} as const;

const examples: [Language, string, string][] = [
  ...Object.entries(sampleDocuments).map(
    ([language, code]) =>
      [language as Language, "пример при открытии", code] as [Language, string, string],
  ),
  ...starterTemplates.map(
    ({ title, code }) => ["python", title, code] as [Language, string, string],
  ),
];

test.each(examples)("%s: %s строится без ошибок и предупреждений", async (language, _, code) => {
  const root = await parsers[language](code);
  for (const splitSheets of [false, true]) {
    const { sheets, errors, warnings } = flowchart(root, { language, splitSheets });
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    expect(sheets?.[0]?.svg).toMatch(/^<svg /u);
  }
});
