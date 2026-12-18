import { expect, test } from "vitest";
import { flowchart } from "../../src/flowchart.ts";
import { sheetExamples } from "../test-support/examples.ts";
import { parsePython } from "../test-support/parse-python.ts";

// До облегчения SVG второй лист `sheets-80` весил 18 901 байт; общие стили на группах дают ≥ 30 %.
const before = 18_901;

test("лист sheets-80 легче прежнего на 30 % и больше", async () => {
  const result = flowchart(await parsePython(sheetExamples["sheets-80"] ?? ""), {
    splitSheets: true,
  });
  const svg = result.sheets?.[1]?.svg ?? "";
  expect(svg.length).toBeGreaterThan(0);
  expect(svg.length).toBeLessThanOrEqual(before * 0.7);
});

test("пустые элементы самозакрыты, у блоков нет повторяющихся стилей", async () => {
  const svg = flowchart(await parsePython("x = 1\nprint(x)")).sheets?.[0]?.svg ?? "";
  expect(svg).not.toMatch(/><\/(?:path|polygon|rect)>/);
  expect(svg.match(/font-family=/g)).toHaveLength(1);
  expect(svg.match(/stroke-width=/g)).toHaveLength(2);
});
