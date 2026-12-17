import { expect, test, vi } from "vitest";
import { canvasShortcuts, runCanvasKey } from "@/features/flowchart/canvas/canvas-shortcuts";

const actions = () => ({
  zoomStep: vi.fn(),
  fitPage: vi.fn(),
  nextSheet: vi.fn(),
  previousSheet: vi.fn(),
  scroll: vi.fn(),
});
const key = (
  value: string,
  modifiers: Partial<Record<"ctrlKey" | "altKey" | "metaKey", boolean>> = {},
) => ({
  key: value,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  ...modifiers,
});

test.each([
  ["+", "zoomStep", [1]],
  ["=", "zoomStep", [1]],
  ["-", "zoomStep", [-1]],
  ["0", "fitPage", []],
  ["PageDown", "nextSheet", []],
  ["PageUp", "previousSheet", []],
  ["ArrowDown", "scroll", [0, 40]],
  ["ArrowLeft", "scroll", [-40, 0]],
] as const)("%s → %s", (value, action, args) => {
  const run = actions();
  expect(runCanvasKey(key(value), run)).toBe(true);
  expect(run[action]).toHaveBeenCalledWith(...args);
});

test.each(["ctrlKey", "altKey", "metaKey"] as const)(
  "с %s клавиши не перехватываются",
  (modifier) => {
    const run = actions();
    expect(runCanvasKey(key("+", { [modifier]: true }), run)).toBe(false);
    expect(run.zoomStep).not.toHaveBeenCalled();
  },
);

test("другие клавиши и Enter области не обрабатываются", () => {
  const run = actions();
  expect(runCanvasKey(key("a"), run)).toBe(false);
  expect(runCanvasKey(key("Enter"), run)).toBe(false);
});

test("таблица для справки: масштаб, вписать, листы, без поиска и двойного щелчка", () => {
  const rows = canvasShortcuts.map(({ label, keys }) => `${label}: ${keys.join(" ")}`);
  expect(rows).toEqual(
    expect.arrayContaining([
      "Увеличить: +",
      "Уменьшить: −",
      "Вписать лист: 0",
      "Следующий лист: PgDn",
      "Предыдущий лист: PgUp",
    ]),
  );
  expect(rows.join()).not.toMatch(/Поиск|Двойной/u);
});
