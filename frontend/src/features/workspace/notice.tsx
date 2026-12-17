import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Notice as NoticeValue } from "./use-notice";

interface NoticeProps {
  readonly notice?: NoticeValue;
  readonly onDismiss: () => void;
  readonly onPause: () => void;
  readonly onResume: () => void;
}

/** Уведомление внизу по центру; таймер на паузе, пока на нём указатель или фокус. */
export function Notice({ notice, onDismiss, onPause, onResume }: NoticeProps) {
  if (!notice) return null;
  const { message, tone, action } = notice;
  return (
    <div
      key={notice.id}
      role={tone === "error" ? "alert" : "status"}
      className="fixed bottom-5.5 left-1/2 z-50 flex w-max max-w-[min(95vw,500px)] -translate-x-1/2 items-center gap-3 rounded-[10px] border border-[#404962] bg-ink py-1.5 pr-2 pl-4 text-sm text-white shadow-notice max-[760px]:bottom-[calc(88px+env(safe-area-inset-bottom))] max-[760px]:max-w-[calc(100vw-24px)] max-[760px]:text-[13px]"
      onPointerEnter={onPause}
      onPointerLeave={onResume}
      onFocus={onPause}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onResume();
      }}
    >
      <span>{message}</span>
      {action && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            action.run();
            onDismiss();
          }}
        >
          {action.label}
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Закрыть уведомление"
        className="text-white hover:bg-white/10 hover:text-white"
        onClick={onDismiss}
      >
        <X />
      </Button>
    </div>
  );
}
