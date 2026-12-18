import { sampleDocuments } from "@writechart/core/sample-code";
import { CodeEditor } from "@/features/code-editor/code-editor";
import { CodeFooter } from "@/features/code-editor/code-footer";
import { CodeToolbar } from "@/features/code-editor/code-toolbar";
import { ExamplesMenu } from "@/features/examples/examples-menu";
import type { HomePageModel } from "./use-home-page";

/** Область кода: панель, поле, ошибки и строка состояния. */
export function CodePane({
  page,
  parked,
}: {
  readonly page: HomePageModel;
  readonly parked?: boolean;
}) {
  const { code, flowchart, selection, settings } = page;
  const { editorRef } = code;
  return (
    <>
      <CodeToolbar
        guideLanguage={!parked && page.tour.active?.step === "language"}
        language={code.language}
        onLanguage={(value) => {
          page.changeLanguage(value);
          page.tour.move("language-selected");
        }}
        examples={
          <ExamplesMenu
            guided={!parked && page.tour.active?.step === "examples"}
            language={code.language}
            code={code.code}
            base={page.document.base}
            onLoad={(example) => {
              page.loadExample(example);
              page.tour.move("example-loaded");
            }}
            onClear={page.clearCode}
          />
        }
        editorRef={editorRef}
        cursor={code.cursor}
        code={code.code}
        title={page.document.title}
        onNotice={(message, tone) => page.notice.notify(message, { tone: tone ?? "info" })}
      />
      <CodeEditor
        ref={editorRef}
        language={code.language}
        initialDocuments={sampleDocuments}
        onChange={code.changeCode}
        onUserInput={page.tour.onInput}
        onCursor={code.setCursor}
        errorLines={flowchart.errorLines}
        selection={selection.selection}
        onCaretLine={selection.moveCaret}
        onBlankClick={selection.clear}
        fontSize={settings.settings.editorFontSize}
        wrapLines={settings.settings.wrapLines}
      />
      <CodeFooter
        status={flowchart.state}
        errors={flowchart.errors}
        warnings={flowchart.warnings}
        cursor={code.cursor}
        onGoTo={page.goToLine}
      />
    </>
  );
}
