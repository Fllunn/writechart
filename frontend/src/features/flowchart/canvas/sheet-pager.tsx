import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { AppMenu, Caret, IconButton, menuItemClass } from "@/components/app-menu";
import { Button } from "@/components/ui/button";
import { DropdownMenuGroup, DropdownMenuItem } from "@/components/ui/dropdown-menu";

interface SheetPagerProps {
  readonly count: number;
  /** Текущий лист с 0. */
  readonly current: number;
  readonly onGo: (index: number) => void;
}

const pagerButton = "text-[#485166] max-[760px]:h-10 max-[760px]:min-w-8.75";

/** «Лист N из M», соседние листы и меню выбора; при одном листе не показывается. */
export function SheetPager({ count, current, onGo }: SheetPagerProps) {
  if (count <= 1) return null;
  const number = current + 1;
  return (
    <fieldset
      aria-label="Листы"
      className="flex items-center gap-1 text-[13px] font-medium whitespace-nowrap tabular-nums"
    >
      <IconButton
        label="Предыдущий лист"
        className={pagerButton}
        disabled={number <= 1}
        onClick={() => onGo(current - 1)}
      >
        <ChevronLeft />
      </IconButton>
      <AppMenu
        name="Выбор листа"
        align="center"
        trigger={
          <Button variant="ghost" className="text-[13px] text-[#485166]">
            Лист {number} из {count}
            <Caret />
          </Button>
        }
      >
        <DropdownMenuGroup>
          {Array.from({ length: count }, (_, index) => (
            <DropdownMenuItem key={index} className={menuItemClass} onClick={() => onGo(index)}>
              Лист {index + 1}
              {index === current && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </AppMenu>
      <IconButton
        label="Следующий лист"
        className={pagerButton}
        disabled={number >= count}
        onClick={() => onGo(current + 1)}
      >
        <ChevronRight />
      </IconButton>
    </fieldset>
  );
}
