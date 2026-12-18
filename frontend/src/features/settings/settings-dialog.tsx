// Диалог «Настройки» (спека flowchart-editor, «Диалог настроек»).
import { Settings2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { AppearanceFields } from "./appearance-fields";
import { Stepper, Toggle } from "./setting-controls";
import { fontSizeRange, hasDefaultSettings, type Settings } from "./settings-model";

interface SettingsDialogProps {
  readonly guide?: ReactNode;
  readonly onVisibilityChange?: (open: boolean) => void;
  readonly settings: Settings;
  readonly onChange: (patch: Partial<Settings>) => void;
  readonly onReset: () => void;
}

const sectionTitle = "mb-1.5 text-[15px] font-semibold";

// На узком экране карточка обучения занимает часть высоты окна.
// Начинаем с первой подсветки, чтобы в поле зрения попала и вторая.
function revealGuideSettings(element: HTMLDivElement | null) {
  element?.scrollIntoView?.({ block: "start" });
}

function FlowchartSection({ settings, onChange, guide }: SettingsDialogProps) {
  return (
    <section aria-labelledby="flowchart-settings-title">
      <h3 id="flowchart-settings-title" className={sectionTitle}>
        Блок-схема
      </h3>
      <Toggle
        title="Показывать комментарии из кода"
        hint="Комментарии попадут в экспорт"
        checked={settings.comments}
        onChange={(comments) => onChange({ comments })}
      />
      <div
        ref={guide ? revealGuideSettings : undefined}
        className={guide ? "scroll-mt-2 rounded-md bg-accent ring-4 ring-accent" : "contents"}
      >
        <Toggle
          title="Разбивать схему на листы"
          hint="Для вставки в отчёт по частям (165 × 257 мм)"
          checked={settings.splitSheets}
          onChange={(splitSheets) => onChange({ splitSheets })}
        />
      </div>
      <Toggle
        title="Сетка"
        hint="Видна только на экране, в экспорт не попадёт"
        checked={settings.grid}
        onChange={(grid) => onChange({ grid })}
      />
      <Toggle
        title="Анимация при выборе блока"
        hint="При нажатии на блок линии от него выделяются цветом"
        checked={settings.linkAnimation}
        onChange={(linkAnimation) => onChange({ linkAnimation })}
      />
    </section>
  );
}

function EditorSection({ settings, onChange }: Pick<SettingsDialogProps, "settings" | "onChange">) {
  return (
    <section aria-labelledby="editor-settings-title">
      <h3 id="editor-settings-title" className={sectionTitle}>
        Редактор кода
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
            : "max-h-[calc(100dvh-34px)] w-[min(480px,calc(100vw-28px))] max-w-none flex flex-col gap-0 overflow-hidden rounded-[18px] p-0 shadow-dialog sm:max-w-none"
        }
      >
        {props.guide}
        <div
          className={
            props.guide
              ? "flex min-h-0 max-h-[calc(100dvh-34px)] flex-col overflow-hidden rounded-[18px] bg-popover shadow-dialog ring-2 ring-primary"
              : "contents"
          }
        >
          <DialogHeader className="shrink-0 px-6 pt-4 pb-2 pr-12">
            <DialogTitle className="text-[21px] font-semibold">Настройки</DialogTitle>
          </DialogHeader>
          <div className="grid min-h-0 min-w-0 gap-4 overflow-y-auto px-6 pb-5 max-sm:px-4">
            <DialogDescription>
              Изменения автоматически сохраняются в этом браузере.
            </DialogDescription>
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
            <Button
              className="justify-self-start"
              variant="ghost"
              disabled={hasDefaultSettings(settings)}
              onClick={onReset}
            >
              По умолчанию
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
