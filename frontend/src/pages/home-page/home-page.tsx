// Все наборы Tinos 400 с unicode-range: браузер качает только нужные (латиница, кириллица).
import "@fontsource/tinos/400.css";
import { CodeEditor } from "@/features/code-editor/code-editor";
import { FlowchartAppearancePanel } from "@/features/flowchart/appearance/flowchart-appearance-panel";
import { FlowchartView } from "@/features/flowchart/canvas/flowchart-view";
import { sampleDocuments } from "@/features/flowchart/sample-code";
import { useSettings } from "@/features/settings/use-settings";
import { EditorOptions } from "./editor-options";
import { FlowchartMessages } from "./flowchart-messages";
import { TemplatePicker } from "./template-picker";
import { useHomePage } from "./use-home-page";

export function HomePage() {
  const { settings, update: updateSettings } = useSettings();
  const { language, flowchart, navigation, editorRef, editor, changeLanguage, loadTemplate } =
    useHomePage(settings);

  return (
    <main className="mx-auto flex min-h-svh max-w-screen-2xl flex-col gap-4 p-4">
      <h1 className="text-3xl font-bold">Writechart</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-2">
          <EditorOptions
            language={language}
            onLanguage={changeLanguage}
            settings={settings}
            onSettings={updateSettings}
          />
          <TemplatePicker language={language} onLoad={loadTemplate} />
          <CodeEditor
            ref={editorRef}
            language={language}
            initialDocuments={sampleDocuments}
            onChange={editor.onChange}
            errorLines={flowchart.errorLines}
            selection={editor.selection}
            onCaretLine={editor.onCaretLine}
          />
        </section>
        <section className="flex flex-col gap-2">
          <FlowchartAppearancePanel
            settings={settings.appearance}
            onChange={(next) => updateSettings({ appearance: next })}
          />
          <FlowchartView
            key={language}
            sheets={flowchart.sheets}
            stale={flowchart.stale}
            preparing={flowchart.preparing}
            splitSheets={flowchart.splitSheets}
            exportDrawio={flowchart.exportDrawio}
            updating={flowchart.updating}
            navigation={navigation}
          />
          <FlowchartMessages errors={flowchart.errors} warnings={flowchart.warnings} />
        </section>
      </div>
    </main>
  );
}
