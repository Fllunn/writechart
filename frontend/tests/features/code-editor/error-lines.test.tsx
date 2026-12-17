import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CodeEditor } from "@/features/code-editor/code-editor";
import { errorLinesOf } from "@/features/code-editor/error-lines";
import { codeField, editorView, select, typeText } from "../../support/code-editor";

const documents = { python: "a\nb\nc", pascal: "p", cpp: "c", csharp: "s" };

function show(errorLines?: ReadonlySet<number>) {
  const props = { language: "python" as const, initialDocuments: documents, onChange: vi.fn() };
  const view = render(<CodeEditor {...props} errorLines={errorLines} />);
  return (next?: ReadonlySet<number>) => view.rerender(<CodeEditor {...props} errorLines={next} />);
}

const markedLines = () =>
  [...codeField().querySelectorAll(".cm-line.cm-error-line")].map((line) => line.textContent);
const markedNumbers = () =>
  [...document.querySelectorAll(".cm-lineNumbers .cm-error-line-number")].map(
    (number) => number.textContent,
  );

test("строка с ошибкой выделена фоном и номером", () => {
  show(new Set([2]));
  expect(errorLinesOf(editorView().state)).toEqual([2]);
  expect(markedLines()).toEqual(["b"]);
  expect(markedNumbers()).toEqual(["2"]);
});

test("строки вне текста не отмечаются", () => {
  show(new Set([3, 9]));
  expect(errorLinesOf(editorView().state)).toEqual([3]);
});

test("правка снимает отметки до следующего результата", () => {
  const update = show(new Set([1, 3]));
  select(1);
  typeText("x");
  expect(errorLinesOf(editorView().state)).toEqual([]);
  expect(markedLines()).toEqual([]);
  update(new Set([2]));
  expect(errorLinesOf(editorView().state)).toEqual([2]);
});

test("без ошибок отметок нет", () => {
  const update = show(new Set([1]));
  update(undefined);
  expect(errorLinesOf(editorView().state)).toEqual([]);
});
