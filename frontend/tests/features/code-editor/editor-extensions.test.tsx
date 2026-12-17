import { tags } from "@lezer/highlight";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CodeEditor } from "@/features/code-editor/code-editor";
import type { EditorLanguage } from "@/features/code-editor/editor-extensions";
import { tokenStyle } from "@/features/code-editor/editor-theme";
import {
  codeField,
  editorText,
  editorView,
  inputChar,
  pressKey,
  select,
} from "../../support/code-editor";

function show(code: string, language: EditorLanguage = "python") {
  const documents = { python: code, pascal: code, cpp: code, csharp: code };
  render(<CodeEditor language={language} initialDocuments={documents} onChange={vi.fn()} />);
}

const head = () => editorView().state.selection.main.head;

test("поле подписано и подсказывает про Escape", () => {
  show("x = 1");
  expect(codeField()).toHaveAccessibleDescription(
    "Чтобы выйти из поля клавишей Tab, сначала нажмите Escape.",
  );
});

test("Tab вставляет четыре пробела в месте курсора и не уводит фокус", () => {
  show("x = 1");
  select(0);
  expect(pressKey("Tab")).toBe(false);
  expect(editorText()).toBe("    x = 1");
  expect(head()).toBe(4);
  select(9);
  pressKey("Tab");
  expect(editorText()).toBe("    x = 1    ");
});

test("Shift+Tab убирает до четырёх пробелов в начале строки", () => {
  show("if a:\n      x = 1");
  select(14);
  pressKey("Tab", { shiftKey: true });
  expect(editorText()).toBe("if a:\n  x = 1");
});

test("Tab и Shift+Tab с выделением нескольких строк сдвигают каждую", () => {
  show("a\nb");
  select(0, 3);
  pressKey("Tab");
  expect(editorText()).toBe("    a\n    b");
  select(0, editorText().length);
  pressKey("Tab", { shiftKey: true });
  expect(editorText()).toBe("a\nb");
});

test("после Escape Tab не перехватывается: браузер переводит фокус", () => {
  show("x = 1");
  select(0);
  pressKey("Escape");
  expect(pressKey("Tab")).toBe(true);
  expect(editorText()).toBe("x = 1");
});

test("открывающая скобка закрывается, курсор между скобками", () => {
  show("print");
  select(5);
  inputChar("(");
  expect(editorText()).toBe("print()");
  expect(head()).toBe(6);
});

test("Pascal: ключевое слово и комментарий подсвечены классами токенов", () => {
  show("begin\n  { заметка }\n  x := 1\nend.", "pascal");
  const spans = [...codeField().querySelectorAll("span")];
  const keyword = spans.find((span) => span.textContent === "begin");
  const comment = spans.find((span) => span.textContent?.includes("заметка"));
  expect(keyword?.className).toContain(tokenStyle.style([tags.keyword]));
  expect(comment?.className).toContain(tokenStyle.style([tags.comment]));
});

test("тексты языков без подсветки ошибок не ломают поле", () => {
  for (const language of ["python", "cpp", "csharp"] as const) {
    const { unmount } = render(
      <CodeEditor
        language={language}
        initialDocuments={{ python: "x", pascal: "x", cpp: "x", csharp: "x" }}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("textbox", { name: "Код программы" })).toHaveTextContent("x");
    unmount();
  }
});
