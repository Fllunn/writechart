import type { FlowchartLanguage } from "@/features/flowchart/engine/flowchart-protocol";
import type { Settings } from "@/features/settings/settings-model";

interface EditorOptionsProps {
  readonly language: FlowchartLanguage;
  readonly onLanguage: (value: string) => void;
  readonly settings: Settings;
  readonly onSettings: (patch: Partial<Settings>) => void;
}

/** Строка над полем кода: язык и галочки схемы. */
export function EditorOptions({ language, onLanguage, settings, onSettings }: EditorOptionsProps) {
  const isCSharp = language === "csharp";
  return (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      <label className="flex items-center gap-2">
        Язык
        <select
          className="rounded-md border bg-background px-2 py-1"
          value={language}
          onChange={({ currentTarget }) => onLanguage(currentTarget.value)}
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
          checked={settings.comments}
          onChange={(event) => onSettings({ comments: event.target.checked })}
        />
        Показывать комментарии
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={settings.splitSheets}
          onChange={(event) => onSettings({ splitSheets: event.target.checked })}
        />
        Разбивать на листы
      </label>
    </div>
  );
}
