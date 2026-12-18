// Диалог «Настройки» (спека flowchart-editor, «Диалог настроек»).
import { Settings2 } from "lucide-react";
import type { ReactNode } from "react";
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
  readonly guide?: ReactNode;
  readonly onVisibilityChange?: (open: boolean) => void;
  readonly settings: Settings;
  readonly onChange: (patch: Partial<Settings>) => void;
  readonly onReset: () => void;
  /** Комментарии недоступны (C#). */
  readonly commentsUnavailable: boolean;
}

const sectionTitle = "mb-1.5 text-[15px] font-semibold";

function FlowchartSection({ settings, onChange, commentsUnavailable, guide }: SettingsDialogProps) {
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
      <div className={guide ? "rounded-md bg-accent ring-4 ring-accent" : "contents"}>
        <Toggle
          title="Разбивать на листы"
          hint="Для вставки в отчёт, 165 × 257 мм"
          checked={settings.splitSheets}
          onChange={(splitSheets) => onChange({ splitSheets })}
        />
      </div>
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
    <Dialog defaultOpen={!!props.guide} onOpenChange={props.onVisibilityChange}>
      <DialogTrigger
        render={
          <Button
            data-tour-target="settings"
            size="lg"
            variant="ghost"
            aria-label="Настройки"
            className="h-9.5 px-3"
          />
        }
      >
        <Settings2 data-icon="inline-start" />
        <span className="max-[760px]:hidden">Настройки</span>
      </DialogTrigger>
      <DialogContent
        overlayClassName={
          props.guide
            ? "bg-[rgba(15,23,42,0.35)] supports-backdrop-filter:backdrop-blur-none"
            : undefined
        }
        className={
          props.guide
            ? "w-[min(440px,calc(100vw-28px))] max-h-[calc(100dvh-34px)] grid-rows-[minmax(0,1fr)_auto] gap-4 overflow-visible bg-transparent p-0 ring-0 sm:max-w-none min-[832px]:w-[792px] min-[832px]:grid-cols-[336px_440px] min-[832px]:grid-rows-1 min-[832px]:items-center"
            : "max-h-[calc(100dvh-34px)] w-[min(440px,calc(100vw-28px))] gap-4.5 overflow-auto rounded-[18px] p-6 shadow-dialog sm:max-w-none"
        }
      >
        {props.guide}
        <div
          className={
            props.guide
              ? "grid max-h-[calc(100dvh-34px)] gap-4.5 overflow-auto rounded-[18px] bg-popover p-6 shadow-dialog ring-2 ring-primary"
              : "contents"
          }
        >
          <DialogHeader>
            <DialogTitle className="text-[21px] font-semibold">Настройки</DialogTitle>
            <DialogDescription>Изменения сохраняются в этом браузере.</DialogDescription>
          </DialogHeader>
          <FlowchartSection {...props} />
          <Separator />
          <div className={props.guide ? "rounded-md bg-accent ring-4 ring-accent" : "contents"}>
            <AppearanceFields
              settings={settings.appearance}
              onChange={(appearance) => onChange({ appearance })}
            />
          </div>
          <Separator />
          <EditorSection settings={settings} onChange={onChange} />
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <Button variant="ghost" onClick={onReset}>
              Сбросить
            </Button>
            <DialogClose render={<Button size="lg" className="px-4.5" />}>Готово</DialogClose>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
