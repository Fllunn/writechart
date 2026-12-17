import type { FlowchartLanguage } from "@/features/flowchart/engine/flowchart-protocol";
import { starterTemplates } from "@/features/flowchart/sample-code";

interface TemplatePickerProps {
  readonly language: FlowchartLanguage;
  readonly onLoad: (id: string) => void;
}

/** «Загрузить шаблон»: для Python; для C# — недоступен, с подсказкой. */
export function TemplatePicker({ language, onLoad }: TemplatePickerProps) {
  const isCSharp = language === "csharp";
  if (language !== "python" && !isCSharp) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <label className="flex flex-wrap items-center gap-2">
        Загрузить шаблон
        <select
          aria-describedby={isCSharp ? "csharp-tools-hint" : "template-replacement-hint"}
          className="rounded-md border bg-background px-2 py-1 disabled:opacity-50"
          disabled={isCSharp}
          value=""
          onChange={(event) => onLoad(event.currentTarget.value)}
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
  );
}
