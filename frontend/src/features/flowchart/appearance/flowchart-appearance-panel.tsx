import type { FlowchartAppearance } from "@writechart/core/flowchart";

/** Выбранный набор оформления и значения своего набора. */
export interface AppearanceSettings {
  readonly preset: "gost" | "custom";
  readonly custom: Required<FlowchartAppearance>;
}

interface Props {
  readonly settings: AppearanceSettings;
  readonly onChange: (settings: AppearanceSettings) => void;
}

const fieldClass = "w-full rounded-md border bg-background px-2 py-1.5";
const terminals = [
  { field: "startLabel", label: "Начальный блок", placeholder: "Начало" },
  { field: "endLabel", label: "Конечный блок", placeholder: "Конец" },
] as const;

export function FlowchartAppearancePanel({ settings, onChange }: Props) {
  const { preset, custom } = settings;
  function update(fields: Partial<typeof custom>) {
    onChange({ preset: "custom", custom: { ...custom, ...fields } });
  }

  return (
    <details className="rounded-md border bg-background text-sm">
      <summary className="cursor-pointer rounded-md px-3 py-2 font-medium hover:bg-muted">
        Оформление схемы
      </summary>
      <div className="grid gap-3 border-t p-3 sm:grid-cols-2">
        <label className="grid gap-1">
          Набор оформления
          <select
            className={fieldClass}
            value={preset}
            onChange={({ currentTarget }) =>
              onChange({ preset: currentTarget.value === "custom" ? "custom" : "gost", custom })
            }
          >
            <option value="gost">Строго по ГОСТ</option>
            <option value="custom">Свой</option>
          </select>
        </label>
        {preset === "custom" && (
          <>
            <label className="grid gap-1">
              Стрелки
              <select
                className={fieldClass}
                value={custom.arrows}
                onChange={({ currentTarget }) =>
                  update({ arrows: currentTarget.value === "all" ? "all" : "gost" })
                }
              >
                <option value="gost">Вверх и влево</option>
                <option value="all">На всех линиях</option>
              </select>
            </label>
            <label className="grid gap-1 sm:col-span-2">
              Подписи ветвей
              <select
                className={fieldClass}
                value={custom.branchLabels}
                onChange={({ currentTarget }) => {
                  const { value } = currentTarget;
                  update({
                    branchLabels:
                      value === "capitalized" || value === "signs" ? value : "lowercase",
                  });
                }}
              >
                <option value="lowercase">да / нет</option>
                <option value="capitalized">Да / Нет</option>
                <option value="signs">+ / −</option>
              </select>
            </label>
            {terminals.map(({ field, label, placeholder }) => (
              <label className="grid gap-1" key={field}>
                {label}
                <input
                  className={fieldClass}
                  value={custom[field]}
                  placeholder={placeholder}
                  onChange={({ currentTarget }) => update({ [field]: currentTarget.value })}
                />
              </label>
            ))}
          </>
        )}
      </div>
    </details>
  );
}
