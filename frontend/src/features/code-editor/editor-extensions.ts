// Расширения поля кода: язык, тема, клавиши, номера строк, подписи доступности.
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentMore,
  indentWithTab,
  redo,
  temporarilySetTabFocusMode,
} from "@codemirror/commands";
import { cpp } from "@codemirror/lang-cpp";
import { python } from "@codemirror/lang-python";
import { bracketMatching, indentUnit, StreamLanguage } from "@codemirror/language";
import { csharp } from "@codemirror/legacy-modes/mode/clike";
import { pascal } from "@codemirror/legacy-modes/mode/pascal";
import { EditorSelection, EditorState, type Extension } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  type ViewUpdate,
} from "@codemirror/view";
import type { FlowchartOptions } from "@writechart/core/flowchart";
import { errorLines } from "./error-lines";
import { editorTheme } from "./editor-theme";

export type EditorLanguage = NonNullable<FlowchartOptions["language"]>;

/** Отступ по Tab — четыре пробела (PEP 8). */
export const indent = "    ";

const pascalLanguage = StreamLanguage.define(pascal);
const csharpLanguage = StreamLanguage.define(csharp);

export function languageSupport(language: EditorLanguage): Extension {
  switch (language) {
    case "python":
      return python();
    case "cpp":
      return cpp();
    case "pascal":
      return pascalLanguage;
    case "csharp":
      return csharpLanguage;
  }
}

/** Escape: следующий Tab выводит фокус из поля; остальные обработчики Escape работают дальше. */
const escapeLeavesWithTab = keymap.of([
  {
    key: "Escape",
    run: (view) => {
      temporarilySetTabFocusMode(view);
      return false;
    },
  },
]);

/**
 * Tab без выделения нескольких строк вставляет отступ в месте курсора; с выделением нескольких
 * строк сдвигает каждую. Shift+Tab — `indentLess` из `indentWithTab`.
 */
const tabInsertsIndent = keymap.of([
  {
    key: "Tab",
    run: (view) => {
      const { state } = view;
      const multiline = state.selection.ranges.some(
        (range) => state.doc.lineAt(range.from).number !== state.doc.lineAt(range.to).number,
      );
      if (multiline) return indentMore(view);
      view.dispatch(
        state.update(state.replaceSelection(indent), { scrollIntoView: true, userEvent: "input" }),
      );
      return true;
    },
  },
]);

/**
 * Ctrl+Shift+Z (Cmd+Shift+Z) повторяет на всех системах: в `historyKeymap` так только на Linux
 * и macOS. Клавиша — по `code`: `key` при Shift зависит от раскладки и браузера.
 */
const redoWithShift = keymap.of([
  {
    any(view, event) {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod || !event.shiftKey || event.altKey || event.code !== "KeyZ") return false;
      event.preventDefault();
      return redo(view);
    },
  },
]);

/** Клик по номеру строки ставит курсор в её начало. */
const clickableLineNumbers = lineNumbers({
  domEventHandlers: {
    mousedown(view, line) {
      view.dispatch({ selection: EditorSelection.cursor(line.from), userEvent: "select.pointer" });
      view.focus();
      return true;
    },
  },
});

interface EditorOptions {
  readonly language: EditorLanguage;
  /** id подсказки про Escape → Tab. */
  readonly describedBy: string;
  readonly onUpdate: (update: ViewUpdate) => void;
}

export function editorExtensions({ language, describedBy, onUpdate }: EditorOptions): Extension[] {
  return [
    languageSupport(language),
    editorTheme,
    clickableLineNumbers,
    highlightActiveLine(),
    highlightActiveLineGutter(),
    bracketMatching(),
    closeBrackets(),
    history(),
    errorLines,
    indentUnit.of(indent),
    EditorState.tabSize.of(indent.length),
    escapeLeavesWithTab,
    tabInsertsIndent,
    redoWithShift,
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
    EditorView.contentAttributes.of({
      "aria-label": "Код программы",
      "aria-describedby": describedBy,
      spellcheck: "false",
      autocapitalize: "off",
      autocorrect: "off",
    }),
    EditorView.updateListener.of(onUpdate),
  ];
}
