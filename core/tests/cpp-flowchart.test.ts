import { expect, test } from "vitest";
import { flowchart } from "@writechart/core/flowchart";
import { gostCheck } from "../src/gost/gost-check.ts";
import { checkSheets } from "../src/gost/sheets-check.ts";
import { convertCpp } from "../src/languages/cpp.ts";
import { layoutParts } from "../src/layout/layout.ts";
import { splitSheets } from "../src/sheets/sheets.ts";
import { renderSvg } from "../src/svg/render-svg.ts";
import { parseCpp } from "./test-support/parse-cpp.ts";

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
