// Все наборы Tinos 400 с unicode-range: браузер качает только нужные (латиница, кириллица).
import "@fontsource/tinos/400.css";
import { useMemo, useState } from "react";
import { CodeInput } from "@/features/flowchart/code-input";
import { FlowchartAppearancePanel } from "@/features/flowchart/appearance/flowchart-appearance-panel";
import type { FlowchartLanguage } from "@/features/flowchart/engine/flowchart-protocol";
import { FlowchartView } from "@/features/flowchart/canvas/flowchart-view";
import {
  cppSampleCode,
  csharpSampleCode,
  pascalSampleCode,
  sampleCode,
  starterTemplates,
} from "@/features/flowchart/sample-code";
import { useFlowchart } from "@/features/flowchart/engine/use-flowchart";
import { useFlowchartAppearance } from "@/features/flowchart/use-flowchart-appearance";
import { useCodeNavigation } from "@/features/flowchart/navigation/use-code-navigation";
import { useStoredFlag } from "@/features/flowchart/use-stored-flag";

/** Ключ галочки «Показывать комментарии» в `localStorage`. */
export const showCommentsKey = "writechart:show-comments";

/** Ключ галочки «Разбивать на листы» в `localStorage`. */
export const splitSheetsKey = "writechart:split-sheets";

const languages: readonly FlowchartLanguage[] = ["python", "pascal", "cpp", "csharp"];

/** Значение из списка «Язык»; незнакомое — Python. */
const languageOf = (value: string): FlowchartLanguage =>
  languages.find((language) => language === value) ?? "python";

export function HomePage() {
  const [language, setLanguage] = useState<FlowchartLanguage>("python");
  const [drafts, setDrafts] = useState<Record<FlowchartLanguage, string>>({
    python: sampleCode,
    pascal: pascalSampleCode,
    cpp: cppSampleCode,
    csharp: csharpSampleCode,
  });
  const [showComments, setShowComments] = useStoredFlag(showCommentsKey, false);
  const [splitSheets, setSplitSheets] = useStoredFlag(splitSheetsKey, true);
  const { settings, update: updateAppearance } = useFlowchartAppearance();
  const isPython = language === "python";
  const isCSharp = language === "csharp";
  const {
    sheets,
    stale,
    preparing,
    errors,
    warnings,
    splitSheets: displayedSplit,
    exportDrawio,
    updating,
    sourceBlocks,
  } = useFlowchart(drafts[language], {
    language,
    comments: !isCSharp && showComments,
    splitSheets,
    appearance: settings.preset === "custom" ? settings.custom : undefined,
  });
  const { selection, moveCaret, clearSelection, navigation } = useCodeNavigation(
    language,
    sourceBlocks,
  );
  const errorLines = useMemo(
    () => new Set(errors.flatMap((error) => (error.line === undefined ? [] : [error.line]))),
    [errors],
  );

  return (
    <main className="mx-auto flex min-h-svh max-w-screen-2xl flex-col gap-4 p-4">
      <h1 className="text-3xl font-bold">Writechart</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              Язык
              <select
                className="rounded-md border bg-background px-2 py-1"
                value={language}
                onChange={({ currentTarget }) => {
                  clearSelection();
                  setLanguage(languageOf(currentTarget.value));
                }}
              >
                <option value="python">Python</option>
                <option value="pascal">Pascal</option>
                <option value="cpp">C++</option>
                <option value="csharp">C#</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-primary disabled:opacity-50"
                disabled={isCSharp}
                aria-describedby={isCSharp ? "csharp-tools-hint" : undefined}
                checked={showComments}
                onChange={(event) => setShowComments(event.target.checked)}
              />
              Показывать комментарии
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={splitSheets}
                onChange={(event) => setSplitSheets(event.target.checked)}
              />
              Разбивать на листы
            </label>
          </div>
          {(isPython || isCSharp) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <label className="flex flex-wrap items-center gap-2">
                Загрузить шаблон
                <select
                  aria-describedby={isCSharp ? "csharp-tools-hint" : "template-replacement-hint"}
                  className="rounded-md border bg-background px-2 py-1 disabled:opacity-50"
                  disabled={isCSharp}
                  value=""
                  onChange={(event) => {
                    const selectedId = event.currentTarget.value;
                    const template = starterTemplates.find(({ id }) => id === selectedId);
                    if (template) {
                      clearSelection();
                      setDrafts((previous) => ({ ...previous, python: template.code }));
                    }
                  }}
                >
                  <option value="" disabled>
                    Выбрать пример
                  </option>
                  {starterTemplates.map(({ id, title }) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
              {isCSharp ? (
                <p id="csharp-tools-hint" className="text-xs text-muted-foreground">
                  Шаблоны и отображение комментариев недоступны для C#.
                </p>
              ) : (
                <p id="template-replacement-hint" className="text-xs text-muted-foreground">
                  Выбор шаблона заменит текущий код.
                </p>
              )}
            </div>
          )}
          <CodeInput
            value={drafts[language]}
            onChange={(code) => setDrafts((previous) => ({ ...previous, [language]: code }))}
            errorLines={errorLines}
            label="Код программы"
            selection={selection}
            onCaretLine={moveCaret}
          />
        </section>
        <section className="flex flex-col gap-2">
          <FlowchartAppearancePanel settings={settings} onChange={updateAppearance} />
          <FlowchartView
            key={language}
            sheets={sheets}
            stale={stale}
            preparing={preparing}
            splitSheets={displayedSplit}
            exportDrawio={exportDrawio}
            updating={updating}
            navigation={navigation}
          />
          {errors.length > 0 && (
            <ul aria-label="Ошибки" className="flex flex-col gap-1 text-sm text-destructive">
              {errors.map((error) => (
                <li key={error.message}>{error.message}</li>
              ))}
            </ul>
          )}
          {warnings.length > 0 && (
            <ul aria-label="Предупреждения" className="flex flex-col gap-1 text-sm text-amber-800">
              {warnings.map((warning) => (
                <li key={warning.message}>{warning.message}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
