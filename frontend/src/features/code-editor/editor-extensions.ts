// Расширения поля кода: язык, тема, клавиши, номера строк, подписи доступности.
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { cpp } from "@codemirror/lang-cpp";
import { python } from "@codemirror/lang-python";
import { bracketMatching, indentUnit, StreamLanguage } from "@codemirror/language";
import { csharp } from "@codemirror/legacy-modes/mode/clike";
import { pascal } from "@codemirror/legacy-modes/mode/pascal";
import { Compartment, EditorSelection, EditorState, type Extension } from "@codemirror/state";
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
import { editorKeymap, indent } from "./editor-shortcuts";

export { indent } from "./editor-shortcuts";

/** Перенос длинных строк: настройка меняется без пересоздания состояния. */
export const wrapping = new Compartment();
export const wrapExtension = (wrap: boolean): Extension => (wrap ? EditorView.lineWrapping : []);

export type EditorLanguage = NonNullable<FlowchartOptions["language"]>;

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
  readonly wrap?: boolean;
  /** Обработчики DOM поля (щелчок по пустому месту). */
  readonly handlers?: Parameters<typeof EditorView.domEventHandlers>[0];
}

export function editorExtensions(options: EditorOptions): Extension[] {
  const { language, describedBy, onUpdate, wrap = true, handlers = {} } = options;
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
    editorKeymap,
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap]),
    wrapping.of(wrapExtension(wrap)),
    EditorView.domEventHandlers(handlers),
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
