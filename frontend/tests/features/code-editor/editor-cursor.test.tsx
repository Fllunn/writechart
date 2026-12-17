import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CodeEditor } from "@/features/code-editor/code-editor";
import { cursorOf, goToLine, isBlankClick } from "@/features/code-editor/editor-cursor";
import { editorShortcuts } from "@/features/code-editor/editor-shortcuts";
import { editorView, pressKey, select } from "../../support/code-editor";

const documents = { python: "a = 1\nif a:\n    b = 2\n", pascal: "", cpp: "", csharp: "" };

test("курсор после 12-го символа 4-й строки — строка 4, позиция 13", () => {
  const state = EditorState.create({ doc: "1\n2\n3\n0123456789ab", selection: { anchor: 18 } });
  expect(cursorOf(state)).toMatchObject({ line: 4, column: 13, canUndo: false, canRedo: false });
});

test("onCursor сообщает положение при открытии и после перемещения", () => {
  const onCursor = vi.fn();
  render(
    <CodeEditor
      language="python"
      initialDocuments={documents}
      onChange={vi.fn()}
      onCursor={onCursor}
    />,
  );
  expect(onCursor).toHaveBeenLastCalledWith(expect.objectContaining({ line: 1, column: 1 }));
  select(9);
  expect(onCursor).toHaveBeenLastCalledWith(expect.objectContaining({ line: 2, column: 4 }));
});

test("goToLine ставит курсор в начало строки и фокус в поле", () => {
  render(<CodeEditor language="python" initialDocuments={documents} onChange={vi.fn()} />);
  const view = editorView();
  goToLine(view, 3);
  expect(cursorOf(view.state)).toMatchObject({ line: 3, column: 1 });
  expect(view.hasFocus).toBe(true);
  goToLine(view, 99);
  expect(cursorOf(view.state).line).toBe(4);
});

function fakeView(lastBottom: number, lineRight: number) {
  const view = new EditorView({ state: EditorState.create({ doc: "a\nbb" }) });
  view.coordsAtPos = (pos: number) =>
    pos === view.state.doc.length
      ? { left: 0, right: lineRight, top: lastBottom - 20, bottom: lastBottom }
      : { left: 0, right: lineRight, top: 0, bottom: 20 };
  view.posAtCoords = (() => 0) as EditorView["posAtCoords"];
  return view;
}

test("пустое место: ниже последней строки или правее конца строки", () => {
  const view = fakeView(100, 50);
  expect(isBlankClick(view, 10, 150)).toBe(true);
  expect(isBlankClick(view, 80, 10)).toBe(true);
  expect(isBlankClick(view, 20, 10)).toBe(false);
  view.destroy();
});

test("щелчок по пустому месту вызывает onBlankClick и не выбирает строку", () => {
  const onBlankClick = vi.fn();
  const onCaretLine = vi.fn();
  render(
    <CodeEditor
      language="python"
      initialDocuments={documents}
      onChange={vi.fn()}
      onBlankClick={onBlankClick}
      onCaretLine={onCaretLine}
    />,
  );
  const view = editorView();
  view.coordsAtPos = () => ({ left: 0, right: 10, top: 0, bottom: 10 });
  view.contentDOM.dispatchEvent(
    new MouseEvent("mousedown", { clientX: 5, clientY: 500, bubbles: true }),
  );
  expect(onBlankClick).toHaveBeenCalledOnce();
  view.dispatch({ selection: { anchor: 6 }, userEvent: "select.pointer" });
  expect(onCaretLine).not.toHaveBeenCalled();
});

test("таблица клавиш поля: отмена, повтор, выход Escape → Tab, без поиска", () => {
  const labels = editorShortcuts.map(({ label, keys }) => `${label}: ${keys.join(" ")}`);
  expect(labels).toContain("Отменить правку: Ctrl Z");
  expect(labels).toContain("Повторить правку: Ctrl Shift Z");
  expect(labels).toContain("Выйти из поля: Esc Tab");
  expect(labels.join()).not.toMatch(/Поиск/u);
});

test("размер шрифта и перенос строк из пропсов", () => {
  const { rerender, container } = render(
    <CodeEditor language="python" initialDocuments={documents} onChange={vi.fn()} fontSize={19} />,
  );
  expect(container.firstElementChild).toHaveStyle({ "--editor-font": "19px" });
  expect(editorView().contentDOM).toHaveClass("cm-lineWrapping");
  rerender(
    <CodeEditor
      language="python"
      initialDocuments={documents}
      onChange={vi.fn()}
      wrapLines={false}
    />,
  );
  expect(editorView().contentDOM).not.toHaveClass("cm-lineWrapping");
});

test("Ctrl+Shift+Z повторяет, а не отменяет", () => {
  render(<CodeEditor language="python" initialDocuments={documents} onChange={vi.fn()} />);
  const view = editorView();
  view.dispatch(view.state.replaceSelection("q"), { userEvent: "input.type" });
  const typed = view.state.doc.toString();
  pressKey("z", { ctrlKey: true });
  expect(view.state.doc.toString()).toBe(documents.python);
  pressKey("Z", { ctrlKey: true, shiftKey: true });
  expect(view.state.doc.toString()).toBe(typed);
  // Chromium при Shift может отдать `key: "z"` (так шлёт Playwright).
  pressKey("z", { ctrlKey: true });
  pressKey("z", { ctrlKey: true, shiftKey: true });
  expect(view.state.doc.toString()).toBe(typed);
});
