import { render } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, test, vi } from "vitest";
import { CodeEditor, type CodeEditorHandle } from "@/features/code-editor/code-editor";
import type { EditorLanguage } from "@/features/code-editor/editor-extensions";
import { editorText, editorView, pressKey, select, typeText } from "../../support/code-editor";

const documents = { python: "x = 1", pascal: "begin end.", cpp: "int x;", csharp: "int y;" };

function setup(language: EditorLanguage = "python") {
  const onChange = vi.fn();
  const ref = createRef<CodeEditorHandle>();
  const props = { initialDocuments: documents, onChange, ref };
  const view = render(<CodeEditor language={language} {...props} />);
  const switchTo = (next: EditorLanguage) =>
    view.rerender(<CodeEditor language={next} {...props} />);
  return { onChange, ref, switchTo };
}

const undo = () => pressKey("z", { ctrlKey: true });
const redo = () => pressKey("y", { ctrlKey: true });
const redoWithShift = () => pressKey("Z", { ctrlKey: true, shiftKey: true });
const head = () => editorView().state.selection.main.head;

describe("тексты по языкам", () => {
  test("показывает пример выбранного языка", () => {
    setup("cpp");
    expect(editorText()).toBe("int x;");
  });

  test("смена языка сохраняет текст и курсор каждого", () => {
    const { switchTo, onChange } = setup();
    select(5);
    typeText("0");
    expect(onChange).toHaveBeenLastCalledWith("x = 10");
    select(2);
    switchTo("cpp");
    expect(editorText()).toBe("int x;");
    select(3);
    typeText("!");
    switchTo("python");
    expect(editorText()).toBe("x = 10");
    expect(head()).toBe(2);
    switchTo("cpp");
    expect(editorText()).toBe("int! x;");
    expect(head()).toBe(4);
  });

  test("у каждого языка своя история: отмена в Python не трогает C++", () => {
    const { switchTo } = setup();
    select(5);
    typeText("2");
    switchTo("cpp");
    select(6);
    typeText(" // c");
    switchTo("python");
    undo();
    expect(editorText()).toBe("x = 1");
    undo();
    expect(editorText()).toBe("x = 1");
    switchTo("cpp");
    expect(editorText()).toBe("int x; // c");
    undo();
    expect(editorText()).toBe("int x;");
    redo();
    expect(editorText()).toBe("int x; // c");
    undo();
    redoWithShift();
    expect(editorText()).toBe("int x; // c");
  });
});

describe("замена текста шаблоном", () => {
  test("replace отменяется одним Ctrl+Z", () => {
    const { ref, onChange } = setup();
    select(5);
    typeText("23");
    ref.current?.replace("a = 1\nb = 2\n");
    expect(editorText()).toBe("a = 1\nb = 2\n");
    expect(onChange).toHaveBeenLastCalledWith("a = 1\nb = 2\n");
    undo();
    expect(editorText()).toBe("x = 123");
    redo();
    expect(editorText()).toBe("a = 1\nb = 2\n");
  });

  test("повторный выбор того же шаблона после правки снова заменяет текст", () => {
    const { ref } = setup();
    ref.current?.replace("a = 1");
    select(5);
    typeText("0");
    ref.current?.replace("a = 1");
    expect(editorText()).toBe("a = 1");
  });

  test("replace не сообщает строку курсора: это не действие в поле", () => {
    const onCaretLine = vi.fn();
    const ref = createRef<CodeEditorHandle>();
    render(
      <CodeEditor
        language="python"
        initialDocuments={documents}
        onChange={vi.fn()}
        onCaretLine={onCaretLine}
        ref={ref}
      />,
    );
    ref.current?.replace("a\nb");
    expect(onCaretLine).not.toHaveBeenCalled();
  });
});
