// Положение курсора и доступность отмены для панели и строки состояния под полем.
import { redoDepth, undoDepth } from "@codemirror/commands";
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";

export interface EditorCursor {
  /** Строка с 1. */
  readonly line: number;
  /** Позиция в строке с 1. */
  readonly column: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export function cursorOf(state: EditorState): EditorCursor {
  const head = state.selection.main.head;
  const line = state.doc.lineAt(head);
  return {
    line: line.number,
    column: head - line.from + 1,
    canUndo: undoDepth(state) > 0,
    canRedo: redoDepth(state) > 0,
  };
}

/**
 * Щелчок по пустому месту поля: ниже последней строки или правее конца строки. Такой щелчок
 * снимает выделение блока, а не выбирает блок строки (спека «Выделение блока»).
 */
export function isBlankClick(view: EditorView, x: number, y: number): boolean {
  const { doc } = view.state;
  const last = view.coordsAtPos(doc.length);
  if (last && y > last.bottom) return true;
  const pos = view.posAtCoords({ x, y });
  if (pos === null) return false;
  const end = view.coordsAtPos(doc.lineAt(pos).to);
  return end !== null && x > end.right + 4;
}

/** Курсор в начало строки, строка видна, фокус в поле. Строки вне текста — последняя строка. */
export function goToLine(view: EditorView, line: number): void {
  const { doc } = view.state;
  const target = doc.line(Math.max(1, Math.min(line, doc.lines)));
  view.dispatch({ selection: { anchor: target.from }, scrollIntoView: true });
  view.focus();
}
