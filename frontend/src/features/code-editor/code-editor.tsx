// Поле кода CodeMirror 6: один EditorView, своё состояние у каждого языка.
import "@fontsource-variable/jetbrains-mono";
import { isolateHistory } from "@codemirror/commands";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import type { SourceRange } from "@writechart/core/flowchart";
import { useId, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import { EditorDocuments } from "./editor-documents";
import { editorExtensions, type EditorLanguage } from "./editor-extensions";
import { caretLineOf, selectRange } from "./editor-selection";
import { setErrorLines } from "./error-lines";

export interface CodeEditorHandle {
  /** Заменить весь текст одним шагом истории: Ctrl+Z возвращает прежний текст. */
  replace(code: string): void;
}

interface CodeEditorProps {
  readonly language: EditorLanguage;
  /** Тексты при открытии страницы, по языкам. */
  readonly initialDocuments: Readonly<Record<EditorLanguage, string>>;
  /** Номера строк с ошибкой, с 1. */
  readonly errorLines?: ReadonlySet<number>;
  /** Диапазон блока, выбранного на схеме. */
  readonly selection?: { readonly range: SourceRange };
  /** Текст активного языка после каждой правки. */
  readonly onChange: (code: string) => void;
  /** Строка курсора после действия пользователя. */
  readonly onCaretLine?: (line: number) => void;
  readonly ref?: Ref<CodeEditorHandle>;
}

export function CodeEditor(props: CodeEditorProps) {
  const { language, errorLines, selection, ref } = props;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const documents = useRef<EditorDocuments>(null);
  const shown = useRef(language);
  const latest = useRef(props);
  const hint = useId();

  useLayoutEffect(() => {
    latest.current = props;
  });

  useLayoutEffect(() => {
    const onUpdate = (update: ViewUpdate) => {
      if (update.docChanged) latest.current.onChange(update.state.doc.toString());
      const line = caretLineOf(update);
      if (line !== undefined) latest.current.onCaretLine?.(line);
    };
    const docs = new EditorDocuments((code) =>
      EditorState.create({
        doc: latest.current.initialDocuments[code],
        extensions: editorExtensions({ language: code, describedBy: hint, onUpdate }),
      }),
    );
    const editor = new EditorView({ state: docs.state(shown.current) });
    host.current?.append(editor.dom);
    documents.current = docs;
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, [hint]);

  useLayoutEffect(() => {
    const editor = view.current;
    const docs = documents.current;
    if (!editor || !docs || shown.current === language) return;
    docs.save(shown.current, editor.state, editor.scrollSnapshot());
    shown.current = language;
    editor.setState(docs.state(language));
    const scroll = docs.scroll(language);
    if (scroll) editor.dispatch({ effects: scroll });
  }, [language]);

  useLayoutEffect(() => {
    view.current?.dispatch({ effects: setErrorLines.of([...(errorLines ?? [])]) });
  }, [errorLines, language]);

  useLayoutEffect(() => {
    const editor = view.current;
    if (!editor || !selection) return;
    selectRange(editor, selection.range);
    editor.focus();
  }, [selection]);

  useImperativeHandle(
    ref,
    () => ({
      replace(code) {
        const editor = view.current;
        if (!editor) return;
        editor.dispatch({
          changes: { from: 0, to: editor.state.doc.length, insert: code },
          selection: EditorSelection.cursor(0),
          annotations: isolateHistory.of("full"),
          scrollIntoView: true,
        });
      },
    }),
    [],
  );

  return (
    <div className="flex h-full max-h-[clamp(20rem,64dvh,80rem)] min-h-80 flex-col overflow-hidden rounded-md border">
      <span id={hint} className="sr-only">
        Чтобы выйти из поля клавишей Tab, сначала нажмите Escape.
      </span>
      <div ref={host} className="min-h-0 flex-1" />
    </div>
  );
}
