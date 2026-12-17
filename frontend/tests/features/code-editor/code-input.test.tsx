import { render } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, test } from "vitest";
import { CodeEditor } from "@/features/code-editor/code-editor";
import {
  codeField,
  editorText,
  editorView,
  pressKey,
  select,
  setEditorText,
} from "../../support/code-editor";

function Harness({ initial, errorLines }: { initial: string; errorLines?: ReadonlySet<number> }) {
  const [, setValue] = useState(initial);
  return (
    <CodeEditor
      language="python"
      initialDocuments={{ python: initial, pascal: "", cpp: "", csharp: "" }}
      onChange={setValue}
      {...(errorLines ? { errorLines } : {})}
    />
  );
}

const lineNumbers = () =>
  // Без невидимого образца ширины колонки.
  [...document.querySelectorAll<HTMLElement>(".cm-lineNumbers .cm-gutterElement")]
    .filter((element) => element.style.visibility !== "hidden")
    .map((element) => element.textContent);

describe("поле кода", () => {
  test("Tab в начале строки вставляет четыре пробела и не уводит фокус", () => {
    render(<Harness initial="x = 1" />);
    editorView().focus();
    select(0);
    expect(pressKey("Tab")).toBe(false);
    expect(editorText()).toBe("    x = 1");
    expect(editorView().state.selection.main.head).toBe(4);
    expect(codeField()).toHaveFocus();
  });

  test("Shift+Tab убирает до четырёх пробелов в начале строки", () => {
    render(<Harness initial={"if a:\n      x = 1"} />);
    select(14);
    pressKey("Tab", { shiftKey: true });
    expect(editorText()).toBe("if a:\n  x = 1");
  });

  test("Tab с выделением нескольких строк сдвигает их все", () => {
    render(<Harness initial={"a\nb"} />);
    select(0, 3);
    pressKey("Tab");
    expect(editorText()).toBe("    a\n    b");
  });

  test("номера строк растут с числом строк", () => {
    render(<Harness initial="a" />);
    expect(lineNumbers()).toEqual(["1"]);
    setEditorText("a\nb\nc");
    expect(lineNumbers()).toEqual(["1", "2", "3"]);
  });

  test("номер строки с ошибкой выделен", () => {
    render(<Harness initial={"a\nb\nc"} errorLines={new Set([2])} />);
    const marked = document.querySelectorAll(".cm-lineNumbers .cm-error-line-number");
    expect([...marked].map((node) => node.textContent)).toEqual(["2"]);
  });
});
