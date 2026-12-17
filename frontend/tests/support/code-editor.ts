// Поле CodeMirror в jsdom: найти редактор, править текст и нажимать клавиши как пользователь.
import { EditorSelection } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { act, screen } from "@testing-library/react";

/** Поле кода по подписи. */
export const codeField = (name = "Код программы") => screen.getByRole("textbox", { name });

export function editorView(name?: string): EditorView {
  const view = EditorView.findFromDOM(codeField(name));
  if (!view) throw new Error("Нет редактора CodeMirror");
  return view;
}

export const editorText = (name?: string) => editorView(name).state.doc.toString();

/** Заменить весь текст, как ввод пользователя (аналог `fireEvent.change` для textarea). */
export function setEditorText(text: string, name?: string) {
  const view = editorView(name);
  act(() => {
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: text },
      selection: EditorSelection.cursor(text.length),
      userEvent: "input.type",
    });
  });
}

/** Ввести текст в месте курсора. */
export function typeText(text: string, name?: string) {
  const view = editorView(name);
  act(() => {
    view.dispatch(view.state.replaceSelection(text), { userEvent: "input.type" });
  });
}

/** Поставить выделение, как щелчок или стрелки пользователя. */
export function select(anchor: number, head = anchor, name?: string) {
  const view = editorView(name);
  act(() => {
    view.dispatch({ selection: EditorSelection.single(anchor, head), userEvent: "select" });
  });
}

/** Коды клавиш, как в браузере: по ним CodeMirror узнаёт Escape и Tab. */
const keyCodes: Readonly<Record<string, number>> = { Tab: 9, Escape: 27, z: 90, Z: 90, y: 89 };

/** Нажать клавишу в поле; `true` — событие не отменено (браузер выполнит своё действие). */
export function pressKey(key: string, modifiers: KeyboardEventInit = {}, name?: string): boolean {
  const view = editorView(name);
  let notPrevented = true;
  act(() => {
    notPrevented = view.contentDOM.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        keyCode: keyCodes[key] ?? 0,
        code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
        bubbles: true,
        cancelable: true,
        ...modifiers,
      }),
    );
  });
  return notPrevented;
}

/** Ввод символа через обработчики ввода CodeMirror (так работает закрытие скобок). */
export function inputChar(char: string, name?: string) {
  const view = editorView(name);
  const { from, to } = view.state.selection.main;
  act(() => {
    const handled = view.state
      .facet(EditorView.inputHandler)
      .some((handler) =>
        handler(view, from, to, char, () => view.state.update(view.state.replaceSelection(char))),
      );
    if (!handled) view.dispatch(view.state.replaceSelection(char), { userEvent: "input.type" });
  });
}
