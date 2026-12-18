// Название схемы и `base` (текст последней загрузки) по языкам. Название не связано с историей
// правок: его меняют только загрузка примера, очистка и переименование (design, решение 3).
import { useCallback, useReducer } from "react";
import type { FlowchartOptions } from "@writechart/core/flowchart";
import { defaultTitle } from "@/lib/file-name";

export type DocumentLanguage = NonNullable<FlowchartOptions["language"]>;

export interface CodeDocument {
  readonly title: string;
  /** Текст последней загрузки или открытия: с ним сравнивается правка перед заменой. */
  readonly base: string;
}

type Documents = Readonly<Record<DocumentLanguage, CodeDocument>>;

type Action =
  | { readonly type: "load"; readonly language: DocumentLanguage; readonly document: CodeDocument }
  | { readonly type: "rename"; readonly language: DocumentLanguage; readonly title: string };

function reduce(documents: Documents, action: Action): Documents {
  const previous = documents[action.language];
  const next =
    action.type === "load" ? action.document : { ...previous, title: action.title.trim() };
  if (!next.title || (next.title === previous.title && next.base === previous.base)) {
    return documents;
  }
  return { ...documents, [action.language]: next };
}

export function useDocuments(
  initial: Readonly<Record<DocumentLanguage, string>>,
  initialTitle = defaultTitle,
) {
  const [documents, dispatch] = useReducer(reduce, initial, (texts) => {
    const open = (base: string): CodeDocument => ({ title: initialTitle, base });
    return {
      python: open(texts.python),
      pascal: open(texts.pascal),
      cpp: open(texts.cpp),
      csharp: open(texts.csharp),
    };
  });
  /** Пример загружен: его название (или «Блок-схема») и код как новый `base`. */
  const load = useCallback(
    (language: DocumentLanguage, title: string, code: string) =>
      dispatch({ type: "load", language, document: { title: title || defaultTitle, base: code } }),
    [],
  );
  const clear = useCallback(
    (language: DocumentLanguage) =>
      dispatch({ type: "load", language, document: { title: defaultTitle, base: "" } }),
    [],
  );
  /** Пустое название не сохраняется. */
  const rename = useCallback(
    (language: DocumentLanguage, title: string) => dispatch({ type: "rename", language, title }),
    [],
  );
  return { documents, load, clear, rename };
}
