import { expect, test } from "vitest";
import { blockAtLine, collectSourceBlocks } from "@/features/flowchart/engine/flowchart-source";

test("связывает диапазоны с листами, пропуская блоки без исходника", () => {
  const pages = [
    { drawing: { shapes: [{ id: "start" }] } },
    {
      drawing: {
        shapes: [{ id: "step", sourceRange: { startLine: 3, endLine: 4 } }],
      },
    },
  ];
  expect(collectSourceBlocks(pages)).toEqual([{ sheet: 1, id: "step", startLine: 3, endLine: 4 }]);
  expect(collectSourceBlocks(null)).toEqual([]);
});

test("выбирает самый узкий диапазон, а при равенстве — первый по порядку", () => {
  const wide = { sheet: 0, id: "a", startLine: 2, endLine: 10 };
  const narrow = { sheet: 1, id: "b", startLine: 3, endLine: 5 };
  const same = { ...narrow, sheet: 2 };
  expect(blockAtLine([wide, narrow, same], 5)).toBe(narrow);
  expect(blockAtLine([wide, narrow, same], 11)).toBeUndefined();
});

test("копирует связанные строки блока", () => {
  const pages = [
    {
      drawing: {
        shapes: [{ id: "if", sourceRange: { startLine: 4, endLine: 4 }, relatedLines: [3, 6] }],
      },
    },
  ];
  expect(collectSourceBlocks(pages)).toEqual([
    { sheet: 0, id: "if", startLine: 4, endLine: 4, relatedLines: [3, 6] },
  ]);
});

const decision = { sheet: 0, id: "if", startLine: 4, endLine: 4, relatedLines: [3, 6] };
const output = { sheet: 0, id: "out", startLine: 5, endLine: 5 };

test("строка else выбирает ромб своего условия", () => {
  expect(blockAtLine([decision, output], 6)).toBe(decision);
});

test("строка комментария над инструкцией выбирает её блок", () => {
  expect(blockAtLine([output, decision], 3)).toBe(decision);
});

test("пустая строка без блока ничего не выбирает", () => {
  expect(blockAtLine([decision, output], 7)).toBeUndefined();
});

test("диапазон важнее связанной строки", () => {
  const loop = { sheet: 0, id: "loop", startLine: 1, endLine: 9 };
  const commented = { sheet: 0, id: "x", startLine: 8, endLine: 8, relatedLines: [5] };
  expect(blockAtLine([commented, loop, output], 5)).toBe(output);
});
