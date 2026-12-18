// Поле кода CodeMirror 6: один EditorView, своё состояние у каждого языка.
import "@fontsource-variable/jetbrains-mono";
import { isolateHistory, redo, undo } from "@codemirror/commands";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import type { SourceRange } from "@writechart/core/flowchart";
import {
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type Ref,
} from "react";
import { cursorOf, goToLine, isBlankClick, type EditorCursor } from "./editor-cursor";
import { EditorDocuments } from "./editor-documents";
import {
  editorExtensions,
  wrapExtension,
  wrapping,
  type EditorLanguage,
} from "./editor-extensions";
import { caretLineOf, selectRange } from "./editor-selection";
import { setErrorLines } from "./error-lines";

export interface CodeEditorHandle {
  /** Заменить весь текст одним шагом истории: Ctrl+Z возвращает прежний текст. */
  replace(code: string): void;
  undo(): void;
  redo(): void;
  /** Курсор в начало строки, фокус в поле. */
  goToLine(line: number): void;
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
  readonly onUserInput?: (() => void) | undefined;
  /** Строка курсора после действия пользователя. */
  readonly onCaretLine?: (line: number) => void;
  /** Положение курсора и история после любого изменения состояния поля. */
  readonly onCursor?: (cursor: EditorCursor) => void;
  /** Щелчок по пустому месту поля. */
  readonly onBlankClick?: () => void;
  /** Размер шрифта, px. */
  readonly fontSize?: number;
  readonly wrapLines?: boolean;
  readonly ref?: Ref<CodeEditorHandle>;
}

function useEditorView(props: CodeEditorProps, hint: string) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>(null);
  const documentsRef = useRef<EditorDocuments>(null);
  const shownRef = useRef(props.language);
  const latestRef = useRef(props);
  const blankRef = useRef(false);

  useLayoutEffect(() => {
    latestRef.current = props;
  });

  useLayoutEffect(() => {
    const onUpdate = (update: ViewUpdate) => {
      if (update.docChanged) latestRef.current.onChange(update.state.doc.toString());
      if (
        update.docChanged &&
        update.transactions.some((t) => t.isUserEvent("input") || t.isUserEvent("delete"))
      )
        latestRef.current.onUserInput?.();
      if (update.docChanged || update.selectionSet)
        latestRef.current.onCursor?.(cursorOf(update.state));
      const line = caretLineOf(update);
      if (line === undefined) return;
      // Щелчок по пустому месту двигает курсор, но выделение блока снимает, а не выбирает.
      if (blankRef.current && update.transactions.some((t) => t.isUserEvent("select.pointer")))
        return;
      latestRef.current.onCaretLine?.(line);
    };
    const handlers = {
      mousedown(event: MouseEvent, editor: EditorView) {
        blankRef.current = isBlankClick(editor, event.clientX, event.clientY);
        if (blankRef.current) latestRef.current.onBlankClick?.();
        return false;
      },
      mouseup() {
        setTimeout(() => (blankRef.current = false));
        return false;
      },
    };
    const docs = new EditorDocuments((code) =>
      EditorState.create({
        doc: latestRef.current.initialDocuments[code],
        extensions: editorExtensions({
          language: code,
          describedBy: hint,
          onUpdate,
          handlers,
          wrap: latestRef.current.wrapLines ?? true,
        }),
      }),
    );
    const editor = new EditorView({ state: docs.state(shownRef.current) });
    hostRef.current?.append(editor.dom);
    documentsRef.current = docs;
    viewRef.current = editor;
    latestRef.current.onCursor?.(cursorOf(editor.state));
    return () => {
      editor.destroy();
      viewRef.current = null;
    };
  }, [hint]);

  return { hostRef, viewRef, documentsRef, shownRef, latestRef };
}

export function CodeEditor(props: CodeEditorProps) {
  const { language, errorLines, selection, ref, fontSize = 16, wrapLines = true } = props;
  const hint = useId();
  const { hostRef, viewRef, documentsRef, shownRef, latestRef } = useEditorView(props, hint);

  useLayoutEffect(() => {
    const editor = viewRef.current;
    const docs = documentsRef.current;
    if (!editor || !docs || shownRef.current === language) return;
    docs.save(shownRef.current, editor.state, editor.scrollSnapshot());
    shownRef.current = language;
    editor.setState(docs.state(language));
    const scroll = docs.scroll(language);
    if (scroll) editor.dispatch({ effects: scroll });
    latestRef.current.onCursor?.(cursorOf(editor.state));
  }, [documentsRef, language, latestRef, shownRef, viewRef]);

  useLayoutEffect(() => {
    viewRef.current?.dispatch({ effects: wrapping.reconfigure(wrapExtension(wrapLines)) });
  }, [language, viewRef, wrapLines]);

  useLayoutEffect(() => {
    viewRef.current?.dispatch({ effects: setErrorLines.of([...(errorLines ?? [])]) });
  }, [errorLines, language, viewRef]);

  useLayoutEffect(() => {
    const editor = viewRef.current;
    if (!editor || !selection) return;
    selectRange(editor, selection.range);
    editor.focus();
  }, [selection, viewRef]);

  useImperativeHandle(
    ref,
    () => ({
      replace(code) {
        const editor = viewRef.current;
        if (!editor) return;
        editor.dispatch({
          changes: { from: 0, to: editor.state.doc.length, insert: code },
          selection: EditorSelection.cursor(0),
          annotations: isolateHistory.of("full"),
          scrollIntoView: true,
        });
      },
      undo() {
        if (viewRef.current) undo(viewRef.current);
        viewRef.current?.focus();
      },
      redo() {
        if (viewRef.current) redo(viewRef.current);
        viewRef.current?.focus();
      },
      goToLine(line) {
        if (viewRef.current) goToLine(viewRef.current, line);
      },
    }),
    [viewRef],
  );

  return (
    <div
      data-tour-target="code"
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{ "--editor-font": `${fontSize}px` } as CSSProperties}
    >
      <span id={hint} className="sr-only">
        Чтобы выйти из поля клавишей Tab, сначала нажмите Escape.
      </span>
      <div ref={hostRef} className="min-h-0 flex-1" />
    </div>
  );
}
