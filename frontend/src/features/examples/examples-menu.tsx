// Меню «Примеры»: примеры текущего языка и «Очистить редактор» с вопросом при изменённом коде.
import { BookOpen, Check, Trash2 } from "lucide-react";
import { useState } from "react";
import { AppMenu, Caret, menuItemClass } from "@/components/app-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { needsConfirmation } from "@/lib/replace-confirmation";
import { examplesOf, type Example, type ExampleLanguage } from "./catalog";
import { ReplaceDialog } from "./replace-dialog";

interface ExamplesMenuProps {
  readonly guided?: boolean;
  readonly language: ExampleLanguage;
  /** Текст поля сейчас. */
  readonly code: string;
  /** Текст последней загрузки или открытия. */
  readonly base: string;
  readonly onLoad: (example: Example) => void;
  readonly onClear: () => void;
}

export function ExamplesMenu({ language, code, base, onLoad, onClear, guided }: ExamplesMenuProps) {
  const [candidate, setCandidate] = useState<Example | null>(null);
  const [clearing, setClearing] = useState(false);
  const request = (example: Example) => {
    if (needsConfirmation(code, base, example.code)) setCandidate(example);
    else onLoad(example);
  };
  const requestClear = () => {
    if (needsConfirmation(code, base, "")) setClearing(true);
    else onClear();
  };
  const close = () => {
    setCandidate(null);
    setClearing(false);
  };
  return (
    <>
      <AppMenu
        name="Выбор примера"
        guided={guided}
        trigger={
          <Button
            data-tour-target="examples"
            variant="ghost"
            className="h-8.5 gap-2 px-2.25 text-sm text-[#e3e8f4] hover:bg-white/10 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white"
          >
            <BookOpen data-icon="inline-start" className="text-[#bdc7dc] max-[389px]:hidden" />
            Примеры
            <Caret />
          </Button>
        }
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 py-1.75 text-xs font-normal">
            Примеры
          </DropdownMenuLabel>
          {examplesOf(language).map((example) => (
            <DropdownMenuItem
              key={example.id}
              className={`${menuItemClass} min-w-[min(262px,100%)]`}
              onClick={() => request(example)}
            >
              {example.label}
              {example.code === base && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="-mx-1.5 my-1.25" />
        <DropdownMenuItem className={menuItemClass} disabled={code === ""} onClick={requestClear}>
          <Trash2 />
          Очистить редактор
        </DropdownMenuItem>
      </AppMenu>
      <ReplaceDialog
        candidate={candidate}
        clearing={clearing}
        onCancel={close}
        onConfirm={() => {
          if (candidate) onLoad(candidate);
          else onClear();
          close();
        }}
      />
    </>
  );
}
