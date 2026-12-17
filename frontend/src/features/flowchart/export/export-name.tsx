// Название схемы в меню «Экспорт»: нажатие открывает поле, Enter и уход фокуса сохраняют
// непустое название, Escape отменяет. Меню остаётся открытым.
import { Pencil } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { menuItemClass } from "@/components/app-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { fileBase } from "@/lib/file-name";

interface ExportNameProps {
  readonly title: string;
  readonly editing: boolean;
  readonly onEditing: (editing: boolean) => void;
  readonly onRename: (title: string) => void;
}

export function ExportName({ title, editing, onEditing, onRename }: ExportNameProps) {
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
        onClick={() => onEditing(true)}
      >
        <span className="min-w-0 truncate">{fileBase(title)}</span>
        <Pencil className="ml-auto" />
      </DropdownMenuItem>
    );
  }
  const finish = (value: string) => {
    const name = value.trim();
    if (name && name !== title) onRename(name);
    onEditing(false);
  };
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Клавиши поля не доходят до меню: иначе поиск по первой букве и стрелки перехватят ввод.
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    const input = event.currentTarget;
    if (event.key === "Escape") input.value = title;
    const menu = input.closest<HTMLElement>('[role="menu"]');
    finish(input.value);
    requestAnimationFrame(() => menu?.querySelector<HTMLElement>('[role="menuitem"]')?.focus());
  }
  return (
    <input
      aria-label="Название схемы"
      ref={field}
      maxLength={70}
      defaultValue={title}
      className="h-9.75 w-full rounded-[7px] border border-primary px-2.25 text-[15px] font-medium outline-offset-[-1px] pointer-coarse:text-base"
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => finish(event.currentTarget.value)}
      onKeyDown={onKeyDown}
    />
  );
}
