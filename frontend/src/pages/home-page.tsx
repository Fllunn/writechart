// Все наборы Tinos 400 с unicode-range: браузер качает только нужные (латиница, кириллица).
import "@fontsource/tinos/400.css";
import { useMemo, useState } from "react";
import { CodeInput } from "@/features/flowchart/code-input";
import { FlowchartView } from "@/features/flowchart/flowchart-view";
import { sampleCode, starterTemplates } from "@/features/flowchart/sample-code";
import { useFlowchart } from "@/features/flowchart/use-flowchart";
import { useStoredFlag } from "@/features/flowchart/use-stored-flag";

/** Ключ галочки «Показывать комментарии» в `localStorage`. */
export const showCommentsKey = "writechart:show-comments";

/** Ключ галочки «Разбивать на листы» в `localStorage`. */
export const splitSheetsKey = "writechart:split-sheets";

export function HomePage() {
  const [code, setCode] = useState(sampleCode);
  const [showComments, setShowComments] = useStoredFlag(showCommentsKey, false);
  const [splitSheets, setSplitSheets] = useStoredFlag(splitSheetsKey, true);
  const { sheets, stale, preparing, errors, warnings } = useFlowchart(code, {
    comments: showComments,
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
              <select className="rounded-md border bg-background px-2 py-1" defaultValue="python">
                <option value="python">Python</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-primary"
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
                  if (template) setCode(template.code);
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
          <CodeInput
            value={code}
            onChange={setCode}
            errorLines={errorLines}
            label="Код программы"
          />
        </section>
        <section className="flex flex-col gap-2">
          <FlowchartView sheets={sheets} stale={stale} preparing={preparing} />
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
