// Связь поля и схемы: выделение диапазона из схемы и строка курсора для схемы. Выделение
// из схемы помечено аннотацией, поэтому оно не возвращается в схему как действие пользователя.
import { Annotation, EditorSelection, type Transaction } from "@codemirror/state";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import type { SourceRange } from "@writechart/core/flowchart";

const fromFlowchart = Annotation.define<boolean>();

/** Действия пользователя, после которых схема подсвечивает блок под курсором. */
const userEvents = ["select", "input", "delete", "move", "undo", "redo"];

const byUser = (transaction: Transaction) =>
  transaction.annotation(fromFlowchart) !== true &&
  userEvents.some((event) => transaction.isUserEvent(event));

/** Выделить строки диапазона целиком и прокрутить к ним. Строки вне текста — ничего. */
export function selectRange(view: EditorView, range: SourceRange): void {
  const { doc } = view.state;
  if (range.startLine < 1 || range.startLine > doc.lines) return;
  const from = doc.line(range.startLine).from;
  const to = doc.line(Math.min(range.endLine, doc.lines)).to;
  view.dispatch({
    selection: EditorSelection.range(from, to),
    scrollIntoView: true,
    annotations: fromFlowchart.of(true),
  });
}

/** Строка курсора (с 1) после действия пользователя; иначе `undefined`. */
export function caretLineOf(update: ViewUpdate): number | undefined {
  if (!update.selectionSet && !update.docChanged) return undefined;
  if (!update.transactions.some(byUser)) return undefined;
  const { state } = update;
  return state.doc.lineAt(state.selection.main.head).number;
}
