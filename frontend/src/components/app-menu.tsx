// Общие элементы панелей: меню с оформлением страницы, стрелка меню, кнопка-иконка, черта.
import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { popupLayer } from "@/lib/popup-layer";
import { cn } from "@/lib/utils";

interface AppMenuProps {
  readonly guided?: boolean | undefined;
  readonly trigger: ReactElement;
  readonly children: ReactNode;
  /** Доступное имя списка. */
  readonly name: string;
  readonly align?: "start" | "center" | "end";
  readonly side?: "top" | "bottom";
  readonly className?: string;
  /** Подсветка пунктов наведением; выключается, пока в меню редактируется поле. */
  readonly highlightOnHover?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
}

export const menuItemClass =
  "min-h-9.25 gap-3 rounded-[7px] px-2.5 py-2 text-sm leading-5.25 data-highlighted:bg-accent data-highlighted:text-[#2141c5] max-[760px]:min-h-10.5 [&_svg:not([class*='size-'])]:size-4.25 [&_svg]:text-[#5f6b85] [&_svg.lucide-check]:text-primary";

export function AppMenu(props: AppMenuProps) {
  return (
    <DropdownMenu
      key={props.guided ? "guided" : "normal"}
      defaultOpen={props.guided}
      modal={props.guided ? false : undefined}
      defaultTriggerId={props.guided ? "guided-trigger" : undefined}
      highlightItemOnHover={props.highlightOnHover ?? true}
      onOpenChange={(open, detail) => {
        if (
          props.guided &&
          !open &&
          (detail.reason === "focus-out" || detail.reason === "outside-press")
        ) {
          detail.cancel();
          return;
        }
        props.onOpenChange?.(open);
      }}
    >
      <DropdownMenuTrigger
        {...(props.guided ? { id: "guided-trigger" } : {})}
        render={props.trigger}
      />
      <DropdownMenuContent
        aria-label={props.name}
        data-guided-menu={props.guided || undefined}
        side={props.side ?? "bottom"}
        align={props.align ?? "start"}
        sideOffset={7}
        container={popupLayer() ?? undefined}
        className={cn(
          "w-max max-w-[calc(100vw-20px)] min-w-41 rounded-xl p-1.5 shadow-menu ring-0 max-h-[min(var(--available-height),76dvh)]",
          props.className,
        )}
      >
        {props.children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Caret() {
  return (
    <ChevronDown
      data-icon="inline-end"
      className="size-3.5! opacity-80 transition-transform group-aria-expanded/button:rotate-180"
    />
  );
}

type IconButtonProps = ComponentProps<typeof Button> & { readonly label: string };

/** Кнопка-иконка: подпись — доступное имя и подсказка. */
export function IconButton({ label, children, ...rest }: IconButtonProps) {
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} {...rest}>
      {children}
    </Button>
  );
}

export function Rule({ className }: { readonly className?: string }) {
  return (
    <Separator
      orientation="vertical"
      className={cn("mx-2.5 h-5! flex-none data-vertical:self-center", className)}
    />
  );
}
