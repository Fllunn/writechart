import { flowchart } from "@writechart/core/flowchart";
import { expect, test } from "vitest";
import { renderAssets } from "./assets.ts";
import { withPrintDensity } from "./png-density.ts";
import { createPngRenderer, pngSize } from "./png.ts";

const { fonts } = renderAssets();

test("text is drawn with the bundled fonts, not system ones", () => {
  // Пустая программа: только «Начало» и «Конец».
  const sheet = flowchart({
    type: "module",
    text: "",
    children: [],
    namedChildren: [],
    childForFieldName: () => null,
    startPosition: { row: 0, column: 0 },
    endPosition: { row: 0, column: 0 },
    isMissing: false,
    hasError: false,
  }).sheets?.[0];
  if (!sheet) throw new Error("no sheet");
  const withFonts = createPngRenderer(fonts)(sheet.svg, sheet.width);
  const withoutFonts = createPngRenderer([])(sheet.svg, sheet.width);
  expect(withFonts.length).toBeGreaterThan(withoutFonts.length);
});

test("pngSize: 300 dpi; too big a sheet gives null", () => {
  expect(pngSize(165, 257)).toEqual({ width: 1949, height: 3035 });
  expect(pngSize(165, 2000)).toBeNull();
  expect(pngSize(0, 10)).toBeNull();
});

test("withPrintDensity refuses data that is not PNG", () => {
  expect(() => withPrintDensity(new Uint8Array([1, 2, 3]))).toThrow("Некорректная сигнатура PNG");
  const signatureOnly = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(() => withPrintDensity(signatureOnly)).toThrow("Не удалось записать плотность PNG");
});
