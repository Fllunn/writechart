// Раздел «Оформление схемы» диалога настроек.
import type { AppearanceSettings } from "./settings-model";
import { Choice, TextField } from "./setting-controls";

interface AppearanceFieldsProps {
  readonly settings: AppearanceSettings;
  readonly onChange: (settings: AppearanceSettings) => void;
}

const terminals = [
  { field: "startLabel", label: "Начальный блок", placeholder: "Начало" },
  { field: "endLabel", label: "Конечный блок", placeholder: "Конец" },
] as const;

export function AppearanceFields({ settings, onChange }: AppearanceFieldsProps) {
  const { preset, custom } = settings;
  const update = (fields: Partial<AppearanceSettings["custom"]>) =>
    onChange({ preset: "custom", custom: { ...custom, ...fields } });
  return (
    <section aria-labelledby="appearance-title">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="appearance-title" className="mb-1.5 text-[15px] font-semibold">
          Оформление схемы
        </h3>
        <small className="text-[12.5px] text-muted-foreground">Влияет и на экспорт</small>
      </div>
      <Choice
        title="Набор"
        value={preset}
        options={[
          ["gost", "Строго по ГОСТ"],
          ["custom", "Свой"],
        ]}
        onChange={(next) => onChange({ preset: next, custom })}
      />
      {preset === "custom" && (
        <div className="mt-0.5 border-l-2 border-accent pl-3">
          <Choice
            title="Стрелки"
            value={custom.arrows}
            options={[
              ["gost", "Вверх и влево"],
              ["all", "На всех линиях"],
            ]}
            onChange={(arrows) => update({ arrows })}
          />
          <Choice
            title="Подписи ветвей"
            value={custom.branchLabels}
            options={[
              ["lowercase", "да / нет"],
              ["capitalized", "Да / Нет"],
              ["signs", "+ / −"],
            ]}
            onChange={(branchLabels) => update({ branchLabels })}
          />
          {terminals.map(({ field, label, placeholder }) => (
            <TextField
              key={field}
              title={label}
              value={custom[field]}
              placeholder={placeholder}
              onChange={(value) => update({ [field]: value })}
            />
          ))}
        </div>
      )}
    </section>
  );
}
