import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CodeEditor } from "@/features/code-editor/code-editor";
import { editorView, pressKey, select, typeText } from "../../support/code-editor";

const documents = { python: "a = 1\nif a:\n    print(a)\n", pascal: "p", cpp: "c", csharp: "s" };

function show() {
  const onCaretLine = vi.fn();
  const props = {
    language: "python" as const,
    initialDocuments: documents,
    onChange: vi.fn(),
    onCaretLine,
  };
  const view = render(<CodeEditor {...props} />);
  const choose = (startLine: number, endLine: number) =>
    view.rerender(<CodeEditor {...props} selection={{ range: { startLine, endLine } }} />);
  return { onCaretLine, choose };
}

const selected = () => {
  const { state } = editorView();
  const { from, to } = state.selection.main;
  return state.sliceDoc(from, to);
};

test("выделение из схемы выделяет строки диапазона и не возвращает курсор в схему", () => {
  const { onCaretLine, choose } = show();
  choose(2, 3);
  expect(selected()).toBe("if a:\n    print(a)");
  expect(onCaretLine).not.toHaveBeenCalled();
});

test("диапазон за концом текста ничего не выделяет", () => {
  const { choose } = show();
  choose(9, 9);
  expect(selected()).toBe("");
});

test("перемещение курсора пользователем сообщает строку", () => {
  const { onCaretLine } = show();
  select(8);
  expect(onCaretLine).toHaveBeenLastCalledWith(2);
});

test("ввод и отмена сообщают строку курсора", () => {
  const { onCaretLine } = show();
  select(20);
  onCaretLine.mockClear();
  typeText("x");
  expect(onCaretLine).toHaveBeenLastCalledWith(3);
  onCaretLine.mockClear();
  pressKey("z", { ctrlKey: true });
  expect(onCaretLine).toHaveBeenCalledTimes(1);
});

test("после выделения из схемы щелчок пользователя снова сообщает строку", () => {
  const { onCaretLine, choose } = show();
  choose(2, 2);
  select(1);
  expect(onCaretLine).toHaveBeenLastCalledWith(1);
});
