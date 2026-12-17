// Название схемы в меню «Экспорт»: нажатие открывает поле, Enter и уход фокуса сохраняют
// непустое название, Escape отменяет. Меню остаётся открытым.
import { Pencil } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { menuItemClass } from "@/components/app-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { fileBase } from "@/lib/file-name";

interface ExportNameProps {
  readonly title: string;
  readonly draft: string | null;
  readonly onDraft: (value: string | null) => void;
  readonly onFinish: () => void;
}

export function ExportName({ title, draft, onDraft, onFinish }: ExportNameProps) {
  const editing = draft !== null;
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) field.current?.focus();
  }, [editing]);
  if (!editing) {
    return (
      <DropdownMenuItem
        closeOnClick={false}
        title="Переименовать схему"
        aria-label={`Название схемы «${title}». Переименовать`}
        className={`${menuItemClass} text-[15px] font-medium`}
        onClick={() => onDraft(title)}
      >
        <span className="min-w-0 truncate">{fileBase(title)}</span>
        <Pencil className="ml-auto" />
      </DropdownMenuItem>
    );
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Клавиши поля не доходят до меню: иначе поиск по первой букве и стрелки перехватят ввод.
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    const input = event.currentTarget;
    const menu = input.closest<HTMLElement>('[role="menu"]');
    if (event.key === "Escape") onDraft(null);
    else onFinish();
    requestAnimationFrame(() => menu?.querySelector<HTMLElement>('[role="menuitem"]')?.focus());
  }
  return (
    <input
      aria-label="Название схемы"
      ref={field}
      maxLength={70}
      value={draft}
      onChange={(event) => onDraft(event.currentTarget.value)}
      className="h-9.75 w-full rounded-[7px] border border-primary px-2.25 text-[15px] font-medium outline-offset-[-1px] pointer-coarse:text-base"
      onFocus={(event) => event.currentTarget.select()}
      onBlur={onFinish}
      onKeyDown={onKeyDown}
    />
  );
}
