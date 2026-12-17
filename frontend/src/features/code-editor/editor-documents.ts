// Тексты по языкам в памяти страницы: у каждого языка свой EditorState (текст, курсор, история)
// и своя прокрутка. После перезагрузки — снова примеры.
import type { EditorState, StateEffect } from "@codemirror/state";
import type { EditorLanguage } from "./editor-extensions";

/** Снимок прокрутки из `EditorView.scrollSnapshot()`: позиция в тексте, а не пиксели. */
export type ScrollSnapshot = StateEffect<unknown>;

export class EditorDocuments {
  readonly #states = new Map<EditorLanguage, EditorState>();
  readonly #scroll = new Map<EditorLanguage, ScrollSnapshot>();
  readonly #create: (language: EditorLanguage) => EditorState;

  constructor(create: (language: EditorLanguage) => EditorState) {
    this.#create = create;
  }

  /** Состояние языка; первое обращение создаёт его из примера. */
  state(language: EditorLanguage): EditorState {
    const existing = this.#states.get(language);
    if (existing) return existing;
    const created = this.#create(language);
    this.#states.set(language, created);
    return created;
  }

  /** Запомнить состояние и прокрутку языка перед сменой. */
  save(language: EditorLanguage, state: EditorState, scroll: ScrollSnapshot): void {
    this.#states.set(language, state);
    this.#scroll.set(language, scroll);
  }

  /** Прокрутка, с которой язык ушёл; язык ещё не показывали — `undefined`. */
  scroll(language: EditorLanguage): ScrollSnapshot | undefined {
    return this.#scroll.get(language);
  }
}
