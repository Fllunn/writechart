import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Плашка над устаревшей схемой: в коде ошибка, показана последняя удачная схема. */
export function StaleBanner({ onGoToError }: { readonly onGoToError: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-none items-center justify-center gap-2 border-b border-[#f4dbae] bg-[#fff2d6] px-3 py-2.5 text-sm leading-snug font-medium text-[#774000] max-[760px]:text-[13px]"
    >
      <CircleAlert aria-hidden="true" className="size-4.5" />
      <span>Схема от предыдущей версии кода</span>
      <Button size="sm" variant="outline" className="ml-1 border-[#e0bf8f]" onClick={onGoToError}>
        К ошибке
      </Button>
    </div>
  );
}
