// Клавиши поля кода: одна таблица даёт и обработчики CodeMirror, и раздел справки.
import {
  indentLess,
  indentMore,
  redo,
  temporarilySetTabFocusMode,
  undo,
} from "@codemirror/commands";
import { keymap, type Command, type KeyBinding } from "@codemirror/view";

/** Отступ по Tab — четыре пробела (PEP 8). */
export const indent = "    ";

export interface EditorShortcut {
  readonly label: string;
  /** Клавиши для справки. */
  readonly keys: readonly string[];
  readonly binding: KeyBinding;
}

/**
 * Tab без выделения нескольких строк вставляет отступ в месте курсора; с выделением нескольких
 * строк сдвигает каждую.
 */
const insertIndent: Command = (view) => {
  const { state } = view;
  const multiline = state.selection.ranges.some(
    (range) => state.doc.lineAt(range.from).number !== state.doc.lineAt(range.to).number,
  );
  if (multiline) return indentMore(view);
  view.dispatch(
    state.update(state.replaceSelection(indent), { scrollIntoView: true, userEvent: "input" }),
  );
  return true;
};

export const editorShortcuts: readonly EditorShortcut[] = [
  {
    label: "Отменить правку",
    keys: ["Ctrl", "Z"],
    binding: { key: "Mod-z", run: undo },
  },
  {
    label: "Повторить правку",
    keys: ["Ctrl", "Shift", "Z"],
    // По `code`: `key` при Shift зависит от раскладки и браузера; Ctrl+Shift+Z — на всех системах.
    binding: {
      any(view, event) {
        const mod = event.ctrlKey || event.metaKey;
        if (!mod || !event.shiftKey || event.altKey || event.code !== "KeyZ") return false;
        event.preventDefault();
        return redo(view);
      },
    },
  },
  { label: "Повторить правку", keys: ["Ctrl", "Y"], binding: { key: "Mod-y", run: redo } },
  { label: "Отступ", keys: ["Tab"], binding: { key: "Tab", run: insertIndent } },
  {
    label: "Убрать отступ",
    keys: ["Shift", "Tab"],
    binding: { key: "Shift-Tab", run: indentLess },
  },
  {
    label: "Выйти из поля",
    keys: ["Esc", "Tab"],
    // Escape: следующий Tab выводит фокус из поля; остальные обработчики Escape работают дальше.
    binding: {
      key: "Escape",
      run: (view) => {
        temporarilySetTabFocusMode(view);
        return false;
      },
    },
  },
];

/**
 * Привязки `any` идут первыми: CodeMirror добавляет их в список клавиши, только если они
 * объявлены раньше её привязки. Иначе Ctrl+Shift+Z с `key: "z"` досталось бы отмене (Mod-z).
 */
const bindings = editorShortcuts.map(({ binding }) => binding);
export const editorKeymap = keymap.of([
  ...bindings.filter((binding) => binding.any),
  ...bindings.filter((binding) => !binding.any),
]);
