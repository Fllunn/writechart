// Диалог «Настройки» (спека flowchart-editor, «Диалог настроек»).
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { AppearanceFields } from "./appearance-fields";
import { Stepper, Toggle } from "./setting-controls";
import { fontSizeRange, type Settings } from "./settings-model";

interface SettingsDialogProps {
  readonly settings: Settings;
  readonly onChange: (patch: Partial<Settings>) => void;
  readonly onReset: () => void;
  /** Комментарии недоступны (C#). */
  readonly commentsUnavailable: boolean;
}

const sectionTitle = "mb-1.5 text-[15px] font-semibold";

function FlowchartSection({ settings, onChange, commentsUnavailable }: SettingsDialogProps) {
  return (
    <section aria-labelledby="flowchart-settings-title">
      <h3 id="flowchart-settings-title" className={sectionTitle}>
        Блок-схема
      </h3>
      <Toggle
        title="Показывать комментарии"
        hint={commentsUnavailable ? "Недоступно для C#" : "Включая экспорт"}
        checked={settings.comments && !commentsUnavailable}
        disabled={commentsUnavailable}
        onChange={(comments) => onChange({ comments })}
      />
      <Toggle
        title="Разбивать на листы"
        hint="Для вставки в отчёт, 165 × 257 мм"
        checked={settings.splitSheets}
        onChange={(splitSheets) => onChange({ splitSheets })}
      />
      <Toggle title="Сетка" checked={settings.grid} onChange={(grid) => onChange({ grid })} />
    </section>
  );
}

function EditorSection({ settings, onChange }: Pick<SettingsDialogProps, "settings" | "onChange">) {
  return (
    <section aria-labelledby="editor-settings-title">
      <h3 id="editor-settings-title" className={sectionTitle}>
        Редактор
      </h3>
      <Stepper
        title="Размер шрифта"
        value={settings.editorFontSize}
        min={fontSizeRange.min}
        max={fontSizeRange.max}
        unit="px"
        less="Уменьшить шрифт"
        more="Увеличить шрифт"
        onChange={(editorFontSize) => onChange({ editorFontSize })}
      />
      <Toggle
        title="Переносить длинные строки"
        checked={settings.wrapLines}
        onChange={(wrapLines) => onChange({ wrapLines })}
      />
      <Toggle
        title="Анимация связей"
        hint="Учитывает настройку движения в системе"
        checked={settings.linkAnimation}
        onChange={(linkAnimation) => onChange({ linkAnimation })}
      />
    </section>
  );
}

export function SettingsDialog(props: SettingsDialogProps) {
  const { settings, onChange, onReset } = props;
  return (
    <Dialog>
      <DialogTrigger
        render={<Button size="lg" variant="ghost" aria-label="Настройки" className="h-9.5 px-3" />}
      >
        <Settings2 data-icon="inline-start" />
        <span className="max-[760px]:hidden">Настройки</span>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-34px)] w-[min(440px,calc(100vw-28px))] gap-4.5 overflow-auto rounded-[18px] p-6 shadow-dialog sm:max-w-none">
        <DialogHeader>
          <DialogTitle className="text-[21px] font-semibold">Настройки</DialogTitle>
          <DialogDescription>Изменения сохраняются в этом браузере.</DialogDescription>
        </DialogHeader>
        <FlowchartSection {...props} />
        <Separator />
        <AppearanceFields
          settings={settings.appearance}
          onChange={(appearance) => onChange({ appearance })}
        />
        <Separator />
        <EditorSection settings={settings} onChange={onChange} />
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <Button variant="ghost" onClick={onReset}>
            Сбросить
          </Button>
          <DialogClose render={<Button size="lg" className="px-4.5" />}>Готово</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
