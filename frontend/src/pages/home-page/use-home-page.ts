import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useDocuments } from "@/features/document/use-documents";
import { openingExample, type Example } from "@/features/examples/catalog";
import type { ViewportHandle } from "@/features/flowchart/zoom/zoom-viewport";
import { useSettings } from "@/features/settings/use-settings";
import { useTour } from "@/features/onboarding/use-tour";
import { useNotice } from "@/features/workspace/use-notice";
import { useWorkspace } from "@/features/workspace/use-workspace";
import { phoneQuery, useMediaQuery } from "@/lib/use-media-query";
import { sampleDocuments } from "@writechart/core/sample-code";
import { useCodeDocuments } from "./use-code-documents";
import { usePageFlowchart } from "./use-page-flowchart";
import { usePageSelection } from "./use-page-selection";

/** Текущий лист и переход к листу (кнопки, меню, PgUp и PgDn) со сбросом выделения. */
function useSheets(count: number, clear: () => void) {
  const viewportRef = useRef<ViewportHandle>(null);
  const [current, setCurrent] = useState(0);
  const sheet = Math.min(current, Math.max(0, count - 1));
  const go = (index: number) => {
    if (index < 0 || index >= count) return;
    clear();
    viewportRef.current?.goToSheet(index);
  };
  return {
    viewportRef,
    current: sheet,
    setCurrent,
    go,
    step: (direction: 1 | -1) => go(sheet + direction),
  };
}

/**
 * Связка фич страницы: поле кода ↔ схема (курсор, выделение, ошибки), документ, настройки,
 * каркас и уведомления. Фичи не импортируют друг друга, поэтому связь живёт на странице.
 */
export function useHomePage() {
  const tour = useTour();
  const settings = useSettings();
  const code = useCodeDocuments();
  const { language, editorRef } = code;
  const documents = useDocuments(sampleDocuments);
  const workspace = useWorkspace();
  const notice = useNotice();
  const phone = useMediaQuery(phoneQuery);
  const flowchart = usePageFlowchart(language, code.code, settings.settings);
  const selection = usePageSelection({
    language,
    blocks: flowchart.sourceBlocks,
    phone,
    animate: settings.settings.linkAnimation,
    notify: notice.notify,
    showCode: workspace.showCode,
  });
  const { clear } = selection;
  const sheets = useSheets(flowchart.sheets?.length ?? 0, clear);
  const { showCode } = workspace;

  const goToLine = useCallback(
    (line: number) => {
      // Поле должно быть видно до фокуса: на телефоне и при развёрнутой схеме оно скрыто.
      flushSync(showCode);
      editorRef.current?.goToLine(line);
    },
    [editorRef, showCode],
  );
  const loadExample = (example: Example) => {
    clear();
    editorRef.current?.replace(example.code);
    documents.load(language, example.title, example.code);
  };
  const clearCode = () => {
    clear();
    editorRef.current?.replace("");
    documents.clear(language);
  };
  const changeLanguage = (value: string) => {
    clear();
    code.selectLanguage(value);
  };
  return {
    settings,
    tour,
    code,
    workspace,
    notice,
    phone,
    flowchart,
    selection,
    sheets,
    document: documents.documents[language],
    rename: (title: string) => documents.rename(language, title),
    goToLine,
    loadExample,
    clearCode,
    changeLanguage,
    openSample: () => loadExample(openingExample(language)),
  };
}

export type HomePageModel = ReturnType<typeof useHomePage>;
