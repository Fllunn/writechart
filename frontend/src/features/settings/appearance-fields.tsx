// Раздел «Оформление схемы» диалога настроек.
import { ArrowChoice } from "./arrow-choice";
import type { AppearanceSettings } from "./settings-model";
import { Choice, TextField } from "./setting-controls";

interface AppearanceFieldsProps {
  readonly settings: AppearanceSettings;
  readonly onChange: (settings: AppearanceSettings) => void;
}

const terminals = [
  { field: "startLabel", label: "Текст начального блока", placeholder: "Начало" },
  { field: "endLabel", label: "Текст конечного блока", placeholder: "Конец" },
] as const;

export function AppearanceFields({ settings, onChange }: AppearanceFieldsProps) {
  const { preset, custom } = settings;
  const update = (fields: Partial<AppearanceSettings["custom"]>) =>
    onChange({ preset: "custom", custom: { ...custom, ...fields } });
  return (
    <section aria-labelledby="appearance-title">
      <h3 id="appearance-title" className="mb-1.5 text-[15px] font-semibold">
        Оформление схемы
      </h3>

      <Choice
        title="Стиль оформления"
        value={preset}
        options={[
          ["gost", "По ГОСТ"],
          ["custom", "Свой"],
        ]}
        onChange={(next) => onChange({ preset: next, custom })}
      />
      {preset === "custom" && (
        <div className="mt-0.5 border-l-2 border-accent pl-3">
          <ArrowChoice value={custom.arrows} onChange={(arrows) => update({ arrows })} />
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
