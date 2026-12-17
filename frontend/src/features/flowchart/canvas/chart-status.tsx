import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** Состояние построения; `null` — схема построена без ошибок и замечаний. */
export type ChartState = "empty" | "updating" | "error" | "warning" | null;

const texts = {
  empty: "Нет кода",
  updating: "Обновление…",
  error: "Ошибка",
  warning: "Есть замечания",
} as const;

const dots = { empty: "bg-[#929caf]", error: "bg-destructive", warning: "bg-warning" } as const;

/** Статус в панели схемы; объявляется программе чтения экрана. */
export function ChartStatus({ state }: { readonly state: ChartState }) {
  return (
    <output className="inline-flex items-center gap-1.75 text-[13px] font-[450] whitespace-nowrap text-[#5e697c] @max-[565px]:sr-only">
      {state === "updating" && (
        <LoaderCircle aria-hidden="true" className="size-3.75 animate-spin text-primary" />
      )}
      {state && state !== "updating" && (
        <i aria-hidden="true" className={cn("size-1.75 rounded-full", dots[state])} />
      )}
      {state && texts[state]}
    </output>
  );
}
