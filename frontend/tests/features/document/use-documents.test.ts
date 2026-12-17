import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useDocuments } from "@/features/document/use-documents";

const texts = {
  python: "print(1)",
  pascal: "begin end.",
  cpp: "int main(){}",
  csharp: "class A{}",
};
const setup = () => renderHook(() => useDocuments(texts));

test("при открытии: «Блок-схема», base — текст открытия, для каждого языка", () => {
  const { result } = setup();
  expect(result.current.documents.python).toEqual({ title: "Блок-схема", base: "print(1)" });
  expect(result.current.documents.csharp).toEqual({ title: "Блок-схема", base: "class A{}" });
});

test("загрузка примера: его название и новый base только у этого языка", () => {
  const { result } = setup();
  act(() => result.current.load("python", "Цикл", "while x: pass"));
  expect(result.current.documents.python).toEqual({ title: "Цикл", base: "while x: pass" });
  expect(result.current.documents.pascal.title).toBe("Блок-схема");
});

test("загрузка примера без названия — «Блок-схема»", () => {
  const { result } = setup();
  act(() => result.current.load("python", "Цикл", "x"));
  act(() => result.current.load("python", "", "y"));
  expect(result.current.documents.python).toEqual({ title: "Блок-схема", base: "y" });
});

test("очистка: «Блок-схема» и пустой base", () => {
  const { result } = setup();
  act(() => result.current.load("cpp", "Пример", "int x;"));
  act(() => result.current.clear("cpp"));
  expect(result.current.documents.cpp).toEqual({ title: "Блок-схема", base: "" });
});

test("переименование: обрезает пробелы, пустое не сохраняет, base не меняет", () => {
  const { result } = setup();
  act(() => result.current.rename("pascal", "  Лабораторная 3 "));
  expect(result.current.documents.pascal).toEqual({ title: "Лабораторная 3", base: "begin end." });
  const before = result.current.documents;
  act(() => result.current.rename("pascal", "   "));
  expect(result.current.documents).toBe(before);
});
