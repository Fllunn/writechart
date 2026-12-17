import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useBlockSelection } from "@/features/flowchart/canvas/use-block-selection";

const blocks = [
  { id: "a", sheet: 0, startLine: 1, endLine: 1 },
  { id: "b", sheet: 0, startLine: 2, endLine: 4 },
];
const setup = () =>
  renderHook(({ document }) => useBlockSelection(document, blocks), {
    initialProps: { document: "python" },
  });

test("при открытии ничего не выделено", () => {
  const { result } = setup();
  expect(result.current.active).toBeUndefined();
  expect(result.current.selection).toBeUndefined();
});

test("строка курсора выделяет блок, строки в поле не выделяются", () => {
  const { result } = setup();
  act(() => result.current.moveCaret(3));
  expect(result.current.active).toBe(blocks[1]);
  expect(result.current.selection).toBeUndefined();
});

test("нажатие на блок выделяет его строки в поле; повтор увеличивает счётчик", () => {
  const { result } = setup();
  act(() => result.current.pick(blocks[0]!));
  expect(result.current.active).toBe(blocks[0]);
  expect(result.current.selection).toEqual({ range: blocks[0] });
  expect(result.current.replay).toBe(0);
  act(() => result.current.pick(blocks[0]!));
  expect(result.current.replay).toBe(1);
  act(() => result.current.pick(blocks[1]!));
  expect(result.current.replay).toBe(1);
});

test("телефон: блок выделен без строк в поле, «Показать в коде» выделяет строки", () => {
  const { result } = setup();
  act(() => result.current.pick(blocks[1]!, false));
  expect(result.current.active).toBe(blocks[1]);
  expect(result.current.selection).toBeUndefined();
  act(() => result.current.reveal());
  expect(result.current.selection).toEqual({ range: blocks[1] });
});

test("сброс снимает выделение и из курсора, и со схемы", () => {
  const { result } = setup();
  act(() => result.current.moveCaret(1));
  act(() => result.current.clear());
  expect(result.current.active).toBeUndefined();
  act(() => result.current.pick(blocks[1]!));
  act(() => result.current.clear());
  expect(result.current.active).toBeUndefined();
  expect(result.current.selection).toBeUndefined();
});

test("курсор другого документа не выделяет блок", () => {
  const { result, rerender } = setup();
  act(() => result.current.moveCaret(1));
  rerender({ document: "pascal" });
  expect(result.current.active).toBeUndefined();
});
