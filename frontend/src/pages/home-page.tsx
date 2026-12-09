// Все наборы Tinos 400 с unicode-range: браузер качает только нужные (латиница, кириллица).
import "@fontsource/tinos/400.css";
import { useMemo, useState } from "react";
import { CodeInput } from "@/features/flowchart/code-input";
import type { FlowchartLanguage } from "@/features/flowchart/flowchart-protocol";
import { FlowchartView } from "@/features/flowchart/flowchart-view";
import { pascalSampleCode, sampleCode, starterTemplates } from "@/features/flowchart/sample-code";
import { useFlowchart } from "@/features/flowchart/use-flowchart";
import { useStoredFlag } from "@/features/flowchart/use-stored-flag";

/** Ключ галочки «Показывать комментарии» в `localStorage`. */
export const showCommentsKey = "writechart:show-comments";

/** Ключ галочки «Разбивать на листы» в `localStorage`. */
export const splitSheetsKey = "writechart:split-sheets";

export function HomePage() {
  const [language, setLanguage] = useState<FlowchartLanguage>("python");
  const [drafts, setDrafts] = useState({ python: sampleCode, pascal: pascalSampleCode });
  const [showComments, setShowComments] = useStoredFlag(showCommentsKey, false);
  const [splitSheets, setSplitSheets] = useStoredFlag(splitSheetsKey, true);
  const isPython = language === "python";
  const {
    sheets,
    stale,
    preparing,
    errors,
    warnings,
    splitSheets: displayedSplit,
    exportDrawio,
  } = useFlowchart(drafts[language], {
    language,
    comments: isPython && showComments,
    splitSheets,
  });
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
                onChange={({ currentTarget }) =>
                  setLanguage(currentTarget.value === "pascal" ? "pascal" : "python")
                }
              >
                <option value="python">Python</option>
                <option value="pascal">Pascal</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={isPython && showComments}
                disabled={!isPython}
                aria-describedby={isPython ? undefined : "pascal-comments-hint"}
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
          {!isPython && (
            <p id="pascal-comments-hint" className="text-xs text-muted-foreground">
              Выносные комментарии пока доступны только для Python.
            </p>
          )}
          {isPython && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <label className="flex flex-wrap items-center gap-2">
                Загрузить шаблон
                <select
                  aria-describedby="template-replacement-hint"
                  className="rounded-md border bg-background px-2 py-1"
                  value=""
                  onChange={(event) => {
                    const selectedId = event.currentTarget.value;
                    const template = starterTemplates.find(({ id }) => id === selectedId);
                    if (template) {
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
              <p id="template-replacement-hint" className="text-xs text-muted-foreground">
                Выбор шаблона заменит текущий код.
              </p>
            </div>
          )}
          <CodeInput
            value={drafts[language]}
            onChange={(code) => setDrafts((previous) => ({ ...previous, [language]: code }))}
            errorLines={errorLines}
            label="Код программы"
          />
        </section>
        <section className="flex flex-col gap-2">
          <FlowchartView
            sheets={sheets}
            stale={stale}
            preparing={preparing}
            splitSheets={displayedSplit}
            exportDrawio={exportDrawio}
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
