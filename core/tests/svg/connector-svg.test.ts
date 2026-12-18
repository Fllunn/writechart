import { describe, expect, test } from "vitest";
import type { Drawing } from "../../src/drawing.ts";
import { convertPython } from "../../src/languages/python.ts";
import { textWidth } from "../../src/layout/fonts/font-metrics.ts";
import { layout } from "../../src/layout/layout.ts";
import { renderSvg } from "../../src/svg/render-svg.ts";
import { parsePython } from "../test-support/parse-python.ts";

async function drawingOf(code: string): Promise<Drawing> {
  const structure = convertPython(await parsePython(code), { comments: false });
  if (!structure.ok) throw new Error(structure.errors.map((e) => e.message).join("\n"));
  return layout(structure.program);
}

const allowedElements = new Set(["svg", "g", "rect", "path", "polygon", "text", "tspan"]);

describe("SVG соединителя", () => {
  test("окружность из двух дуг path с контуром фигуры, метка по центру", async () => {
    const drawing = await drawingOf("x = 1");
    const svg = renderSvg({
      ...drawing,
      connectors: [{ x: 20, y: 30, diameter: 7, label: "Б1", role: "out" }],
    });
    const group = /<g><path d="([^"]+)"\/>(<g [^>]*><text [^>]*>Б1<\/text><\/g>)<\/g>/.exec(svg);
    expect(group?.[1]).toBe("M 16.5 30 A 3.5 3.5 0 0 1 23.5 30 A 3.5 3.5 0 0 1 16.5 30 Z");
    expect(group?.[2]).toContain('x="20"');
    expect(group?.[2]).toContain('text-anchor="middle"');
    for (const [, name] of svg.matchAll(/<([a-z]+)[\s>/]/g)) {
      expect(allowedElements.has(name ?? "")).toBe(true);
    }
  });

  test("метка «Б1» помещается в окружность с полями", async () => {
    const drawing = await drawingOf("x = 1");
    const { font, size } = drawing.style;
    const diameter = 2 * size;
    // Ширина строки — хорда на высоте половины кегля от центра, по полю кегль / 4 с каждой стороны.
    const chord = 2 * Math.sqrt((diameter / 2) ** 2 - (size / 2) ** 2);
    expect(textWidth(font, "Б1", size) + size / 2).toBeLessThanOrEqual(chord);
  });

  test("без соединителей разметка прежняя", async () => {
    const drawing = await drawingOf("x = 1\nprint(x)");
    // Окружность соединителя — две дуги подряд; у терминатора дуги разделены прямыми.
    expect(renderSvg(drawing)).not.toMatch(/A [\d.]+ [\d.]+ 0 0 1 [\d.]+ [\d.]+ A /);
  });
});

describe("размер SVG листа", () => {
  test("масштаб меняет width и height, viewBox остаётся 1:1", async () => {
    const drawing = await drawingOf("x = 1");
    const sheet: Drawing = { ...drawing, width: 231, height: 360 };
    const svg = renderSvg(sheet, 165 / 231);
    expect(svg).toContain('width="165mm"');
    expect(svg).toContain('height="257.14mm"');
    expect(svg).toContain('viewBox="0 0 231 360"');
  });

  test("при масштабе 1 SVG прежний", async () => {
    const drawing = await drawingOf("x = 1\nprint(x)");
    expect(renderSvg(drawing, 1)).toBe(renderSvg(drawing));
  });
});
