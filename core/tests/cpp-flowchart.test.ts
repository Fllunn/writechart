import { expect, test } from "vitest";
import { flowchart, prepareFlowchart, type FlowchartOptions } from "@writechart/core/flowchart";
import { gostCheck } from "../src/gost/gost-check.ts";
import { checkSheets } from "../src/gost/sheets-check.ts";
import { convertCpp } from "../src/languages/cpp.ts";
import { layoutParts } from "../src/layout/layout.ts";
import { splitSheets } from "../src/sheets/sheets.ts";
import { renderSvg } from "../src/svg/render-svg.ts";
import { parseCpp } from "./test-support/parse-cpp.ts";
import { parsePython } from "./test-support/parse-python.ts";

test("пустой main даёт один SVG с началом и концом", async () => {
  const result = flowchart(await parseCpp("int main() {}"), { language: "cpp" });
  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([]);
  expect(result.sheets).toHaveLength(1);
  expect(result.sheets?.[0]?.svg).toContain(">Начало<");
  expect(result.sheets?.[0]?.svg).toContain(">Конец<");
});

test("строки C++ экранируются в SVG", async () => {
  const result = flowchart(await parseCpp('int main() { std::cout << "<rect>&"; }'), {
    language: "cpp",
  });
  expect(result.errors).toEqual([]);
  expect(result.sheets?.[0]?.svg).toContain("&lt;rect&gt;&amp;");
});

test("длинная схема C++ возвращается на листах с согласованными размерами и соединителями", async () => {
  const root = await parseCpp(`int main() {
    int x = 0;
    ${"x += 1;\n".repeat(90)}
    std::cout << x;
  }`);
  const converted = convertCpp(root);
  if (!converted.ok) throw new Error(JSON.stringify(converted.errors));
  const { sheets } = splitSheets(layoutParts(converted.program));
  expect(sheets.length).toBeGreaterThan(1);
  expect(sheets[0]?.drawing.connectors.length).toBeGreaterThan(0);
  expect(checkSheets(sheets)).toEqual([]);

  const result = flowchart(root, { language: "cpp", splitSheets: true });
  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([]);
  expect(result.sheets).toHaveLength(sheets.length);
  for (const [index, sheet] of sheets.entries()) {
    expect(gostCheck(sheet.drawing)).toEqual([]);
    const output = result.sheets?.[index];
    expect(output?.svg).toBe(renderSvg(sheet.drawing, sheet.scale));
    expect(output?.svg).toContain(`width="${output?.width}mm" height="${output?.height}mm"`);
  }
});

test("язык C++ идёт через подготовку для предпросмотра и экспорта", async () => {
  const prepared = prepareFlowchart(await parseCpp("int main() { std::cout << 1; }"), {
    language: "cpp",
  });
  expect(prepared.errors).toEqual([]);
  expect(prepared.pages).toHaveLength(1);
});

test("незнакомый язык во время работы строит схему как Python", async () => {
  const root = await parsePython("print(1)\n");
  for (const language of ["constructor", "toString", "__proto__"]) {
    const result = flowchart(root, { language } as unknown as FlowchartOptions);
    expect(result.errors).toEqual([]);
    expect(result).toEqual(flowchart(root));
  }
});
