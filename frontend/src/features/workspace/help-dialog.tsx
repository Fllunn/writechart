// Справка: связь кода и схемы, масштаб, список клавиш из тех же таблиц, что и обработчики.
import { CircleHelp } from "lucide-react";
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

export interface ShortcutRow {
  readonly label: string;
  /** Клавиши для показа, например `["Ctrl", "Z"]`. */
  readonly keys: readonly string[];
  readonly alternatives?: readonly (readonly string[])[];
}

export interface ShortcutSection {
  readonly title: string;
  readonly description?: string;
  readonly rows: readonly ShortcutRow[];
}

function Shortcuts({ section }: { readonly section: ShortcutSection }) {
  return (
    <section aria-label={section.title}>
      <h4 className="mb-1 text-[13px] font-medium text-black">{section.title}</h4>
      {section.description && (
        <p className="mb-1 text-[13px] text-muted-foreground">{section.description}</p>
      )}
      <ul>
        {section.rows.map(({ label, keys, alternatives = [] }) => (
          <li key={label} className="flex flex-wrap items-center justify-end gap-1 py-1">
            <span className="mr-auto">{label}</span>
            {[keys, ...alternatives].map((combination, index) => (
              <span key={combination.join("+")} className="inline-flex items-center gap-1">
                {index > 0 && <span className="text-xs text-muted-foreground">или</span>}
                {combination.map((key) => (
                  <kbd
                    key={key}
                    className="rounded-[5px] border bg-[#f7f8fb] px-1.75 py-0.5 font-sans text-xs shadow-xs"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

interface HelpProps {
  readonly sections: readonly ShortcutSection[];
  readonly actions?: readonly { label: string; run: () => void }[];
}
export function HelpDialog({ sections, actions }: HelpProps) {
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            data-tour-target="help"
            variant="ghost"
            size="icon-lg"
            aria-label="Справка"
            title="Справка"
          />
        }
      >
        <CircleHelp className="size-5" />
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-34px)] w-[min(440px,calc(100vw-28px))] gap-4.5 overflow-auto rounded-[18px] p-6 shadow-dialog sm:max-w-none">
        <DialogHeader>
          <DialogTitle className="text-[21px] font-semibold">Работа с Writechart</DialogTitle>
          <DialogDescription>
            На сайте код обрабатывается в браузере. Черновики хранятся до перезагрузки страницы.
          </DialogDescription>
        </DialogHeader>
        {actions && (
          <div className="flex flex-wrap gap-2">
            {actions.map(({ label, run }, index) => (
              <DialogClose
                key={label}
                render={<Button variant={index === 0 ? "default" : "outline"} onClick={run} />}
              >
                {label}
              </DialogClose>
            ))}
          </div>
        )}
        <p>
          Выберите строку кода, чтобы найти её блок на схеме. Нажмите на блок, чтобы перейти к его
          строкам.
        </p>
        <p>
          Масштаб меняется кнопками под схемой, Ctrl и колесом мыши или двумя пальцами. Схему можно
          перемещать мышью с зажатой кнопкой. «Вписать» показывает весь лист. Сетка и выделение в
          файлы не попадают.
        </p>
        <Separator />
        <section aria-labelledby="help-keys" className="flex flex-col gap-3">
          <h3 id="help-keys" className="text-[15px] font-semibold">
            Клавиши
          </h3>
          {sections.map((section) => (
            <Shortcuts key={section.title} section={section} />
          ))}
        </section>
      </DialogContent>
    </Dialog>
  );
}
