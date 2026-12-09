import { expect, test } from "vitest";
import { prepareFlowchart, renderFlowchart } from "../src/flowchart.ts";
import { parsePython } from "./test-support/parse-python.ts";

test("подготовка сохраняет один чертёж без разбиения и все чертежи с разбиением", async () => {
  const root = await parsePython("x = 0\n" + "x += 1\n".repeat(90) + "print(x)\n");
  const whole = prepareFlowchart(root);
  expect(whole.errors).toEqual([]);
  expect(whole.pages).toHaveLength(1);
  expect(whole.pages?.[0]?.scale).toBe(1);
  expect(whole.pages?.[0]?.drawing.shapes[0]?.role).toBe("start");

  const prepared = prepareFlowchart(root, { splitSheets: true });
  const pages = prepared.pages ?? [];
  expect(prepared.errors).toEqual([]);
  expect(pages.length).toBeGreaterThan(1);
  expect(pages[0]?.drawing.connectors.length).toBeGreaterThan(0);

  const preview = renderFlowchart(prepared);
  expect(preview.sheets).toHaveLength(pages.length);
  for (const [index, { drawing, scale }] of pages.entries()) {
    const sheet = preview.sheets?.[index];
    expect(sheet?.width).toBeCloseTo(drawing.width * scale, 2);
    expect(sheet?.height).toBeCloseTo(drawing.height * scale, 2);
    expect(sheet?.svg).toMatch(/^<svg /);
  }
});

test("ошибка разбора даёт диагностику и не даёт чертежей или SVG", async () => {
  const prepared = prepareFlowchart(await parsePython("if x\n    print(x)\n"));
  expect(prepared.pages).toBeNull();
  expect(prepared.errors).toMatchObject([{ line: 1 }]);
  expect(renderFlowchart(prepared)).toEqual({
    sheets: null,
    warnings: prepared.warnings,
    errors: prepared.errors,
  });
});
