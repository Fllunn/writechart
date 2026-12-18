// Каждый пример каждого языка строится без ошибок и предупреждений (спека flowchart-editor,
// «В редакторе доступны учебные шаблоны»).
import { gostCheck } from "../src/gost/gost-check.ts";
import { expect, test } from "vitest";
import { prepareFlowchart, renderFlowchart, type FlowchartOptions } from "../src/flowchart.ts";
import { sampleDocuments, languageTemplates } from "../src/sample-code.ts";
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
  ...Object.entries(languageTemplates).flatMap(([language, items]) =>
    items.map(
      ({ title, code }) => [language as Language, title, code] as [Language, string, string],
    ),
  ),
];

test.each(examples)("%s: %s строится без ошибок и предупреждений", async (language, _, code) => {
  const root = await parsers[language](code);
  for (const splitSheets of [false, true]) {
    const prepared = prepareFlowchart(root, { language, splitSheets, comments: true });
    const { sheets, errors, warnings } = renderFlowchart(prepared);
    expect(prepared.pages?.flatMap((page) => gostCheck(page.drawing))).toEqual([]);

    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    expect(sheets?.[0]?.svg).toMatch(/^<svg /u);
  }
});

test.each(Object.keys(parsers) as Language[])(
  "%s: все фигуры, комментарии и переход между колонками одного листа",
  async (language) => {
    const kinds = new Set<string>();
    const programs = [
      sampleDocuments[language],
      ...languageTemplates[language].map((item) => item.code),
    ];
    for (const code of programs) {
      const root = await parsers[language](code);
      const { pages } = prepareFlowchart(root, { language, splitSheets: true, comments: true });
      for (const page of pages ?? [])
        for (const shape of page.drawing.shapes) kinds.add(shape.kind);
    }
    expect([...kinds].sort()).toEqual([
      "data",
      "decision",
      "predefined",
      "preparation",
      "process",
      "terminator",
    ]);
    const example = async (id: string) => {
      const code = languageTemplates[language].find((item) => item.id === id)?.code ?? "";
      const root = await parsers[language](code);
      return prepareFlowchart(root, { language, splitSheets: true, comments: true }).pages ?? [];
    };
    const square = await example("square");
    expect(square.flatMap((page) => page.drawing.comments)).toHaveLength(1);
    const shapes = square.flatMap((page) => page.drawing.shapes);
    expect(shapes.some((shape) => shape.kind === "predefined")).toBe(true);
    expect(
      shapes
        .flatMap((shape) => shape.lines)
        .flatMap((line) => line)
        .some((part) => part.kind === "sup" && part.text === "2"),
    ).toBe(true);
    const sheets = await example("pages");
    expect(sheets).toHaveLength(1);
    const outputs = sheets[0]?.drawing.shapes.filter((shape) => shape.kind === "data");
    expect(
      outputs?.map(
        (shape) =>
          shape.lines
            .flat()
            .map((part) => part.text)
            .join("")
            .match(/\d+$/)?.[0],
      ),
    ).toEqual(Array.from({ length: 25 }, (_, index) => String(index + 1)));
    const outgoing = sheets[0]?.drawing.connectors
      .filter((item) => item.role === "out")
      .map((item) => item.label);
    const incoming = sheets[0]?.drawing.connectors
      .filter((item) => item.role === "in")
      .map((item) => item.label);
    expect(incoming?.some((label) => outgoing?.includes(label))).toBe(true);
  },
);
