// Строки с ошибками: фон строки и номер в колонке номеров. Правка снимает отметки до
// следующего результата (спека «Правка после ошибки»).
import {
  RangeSet,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutterLineClass,
  type DecorationSet,
} from "@codemirror/view";

/** Номера строк с ошибкой, с 1. */
export const setErrorLines = StateEffect.define<readonly number[]>();

class ErrorNumber extends GutterMarker {
  override elementClass = "cm-error-line-number";
}

const errorLine = Decoration.line({ class: "cm-error-line", attributes: { "data-error": "" } });
const errorNumber = new ErrorNumber();

function decorate(state: EditorState, lines: readonly number[]): DecorationSet {
  const starts = [...new Set(lines)]
    .filter((line) => line >= 1 && line <= state.doc.lines)
    .toSorted((left, right) => left - right)
    .map((line) => state.doc.line(line).from);
  return Decoration.set(starts.map((from) => errorLine.range(from)));
}

const errorField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let next = transaction.docChanged ? Decoration.none : value;
    for (const effect of transaction.effects) {
      if (effect.is(setErrorLines)) next = decorate(transaction.state, effect.value);
    }
    return next;
  },
  provide: (field) => [
    EditorView.decorations.from(field),
    gutterLineClass.from(field, (decorations) => {
      const markers: ReturnType<typeof errorNumber.range>[] = [];
      for (let cursor = decorations.iter(); cursor.value; cursor.next()) {
        markers.push(errorNumber.range(cursor.from));
      }
      return RangeSet.of(markers);
    }),
  ],
});

/** Отмеченные строки, с 1: для тестов и проверки состояния. */
export function errorLinesOf(state: EditorState): number[] {
  const lines: number[] = [];
  for (let cursor = state.field(errorField).iter(); cursor.value; cursor.next()) {
    lines.push(state.doc.lineAt(cursor.from).number);
  }
  return lines;
}

export const errorLines: Extension = errorField;
