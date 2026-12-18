import { expect, test } from "vitest";
import { splitSheets } from "../../src/sheets/sheets.ts";
import { checkSheets } from "../../src/gost/sheets-check.ts";
import { assignments, longWhile, partsOf } from "./sheets-support.ts";

test.each([
  ["while", longWhile(50), 3],
  [
    "if",
    ["a = 1", "if a:", assignments(50, "    "), "else:", "    a = 2", "print(a)"].join("\n"),
    2,
  ],
])("%s целиком на уменьшенном листе между двумя переходами", async (_, code, before) => {
  const { sheets } = splitSheets(await partsOf(code));
  expect(checkSheets(sheets)).toEqual([]);
  expect(sheets.map((sheet) => sheet.drawing.connectors.map((c) => c.label).sort())).toEqual([
    ["А"],
    ["А", "Б"],
    ["Б"],
  ]);
  expect(sheets[0]?.drawing.shapes).toHaveLength(before);
  expect(sheets[1]?.scale).toBeLessThan(2.5 / 3.5);
  expect(sheets[1]?.drawing.shapes.length).toBeGreaterThan(50);
});
