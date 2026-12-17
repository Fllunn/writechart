import { expect, test } from "vitest";
import { defaultTitle, fileBase, fileName } from "@/lib/file-name";

test("запрещённые символы заменяются на «-», точка в конце убирается", () => {
  expect(fileName("Лаб: 3/4.", "svg")).toBe("Лаб- 3-4.svg");
  expect(fileBase('a\\b/c:d*e?f"g<h>i|j')).toBe("a-b-c-d-e-f-g-h-i-j");
});

test("точки и пробелы в конце убираются", () => {
  expect(fileBase("Цикл . . ")).toBe("Цикл");
});

test("длина не больше 80 символов, хвостовые пробелы после обрезки убираются", () => {
  expect(fileBase("я".repeat(100))).toHaveLength(80);
  expect(fileBase(`${"a".repeat(79)} b`)).toBe("a".repeat(79));
});

test("пустой результат — «Блок-схема»", () => {
  expect(fileBase("")).toBe(defaultTitle);
  expect(fileBase(" . ")).toBe(defaultTitle);
  expect(fileName("...", "png")).toBe("Блок-схема.png");
});

test("номер листа добавляет «-лист-N»", () => {
  expect(fileName("Цикл", "svg", 2)).toBe("Цикл-лист-2.svg");
});
