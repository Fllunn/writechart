import { expect, test } from "vitest";
import { rangeOf } from "../../src/languages/syntax-node.ts";
import { layout } from "../../src/layout/layout.ts";

test("граница на нулевой колонке исключает следующую строку", () => {
  const startPosition = { row: 2, column: 4 };
  expect(rangeOf({ startPosition, endPosition: { row: 5, column: 0 } })).toEqual({
    startLine: 3,
    endLine: 5,
  });
  expect(rangeOf({ startPosition, endPosition: { row: 2, column: 12 } })).toEqual({
    startLine: 3,
    endLine: 3,
  });
});

test("раскладка передаёт диапазон решения и дополняет номер строки процесса", () => {
  const drawing = layout({
    body: [
      {
        kind: "if",
        line: 2,
        sourceRange: { startLine: 2, endLine: 4 },
        condition: [{ kind: "text", text: "x > 0" }],
        then: [{ kind: "process", line: 5, text: [{ kind: "text", text: "x = 0" }] }],
        else: [],
      },
    ],
  });
  expect(drawing.shapes.find(({ kind }) => kind === "decision")).toMatchObject({
    sourceLine: 2,
    sourceRange: { startLine: 2, endLine: 4 },
  });
  expect(drawing.shapes.find(({ kind }) => kind === "process")).toMatchObject({
    sourceLine: 5,
    sourceRange: { startLine: 5, endLine: 5 },
  });
  expect(drawing.shapes.filter(({ role }) => role).map(({ sourceRange }) => sourceRange)).toEqual([
    undefined,
    undefined,
  ]);
});
