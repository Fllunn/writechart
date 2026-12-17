import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { steps } from "./steps";
import type { Tour } from "./use-tour";

export function TourCard({ tour, phone }: { readonly tour: Tour; readonly phone: boolean }) {
  const index = steps.findIndex((item) => item.id === tour.active?.step);
  const item = steps[index];
  const title = item?.title ?? "Обучение завершено";
  const text = item
    ? phone && "phone" in item
      ? item.phone
      : item.text
    : "В разделе «Справка» доступны подсказки, сочетания клавиш и повторное прохождение обучения.";
  return (
    <section
      aria-label="Обучение"
      className="relative w-full rounded-2xl border bg-white p-4 text-left text-sm text-foreground shadow-dialog [color-scheme:light]"
    >
      <div aria-live="polite" aria-atomic="true" id="tour-description">
        <div className="flex items-center justify-between gap-2 pr-9">
          <h2 className="text-base font-semibold">{title}</h2>
          {item && (
            <span className="text-xs text-muted-foreground">
              <span aria-hidden="true">
                {index + 1}/{steps.length}
              </span>
              <span className="sr-only">
                Шаг {index + 1} из {steps.length}
              </span>
            </span>
          )}
        </div>
        <p className="mt-2 leading-5 text-muted-foreground">{text}</p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="absolute right-2 top-2"
        aria-label="Закрыть обучение"
        onClick={tour.close}
      >
        <X />
      </Button>
      <div className="mt-4 flex justify-end gap-2">
        {index > 0 && (
          <Button variant="ghost" onClick={() => tour.move("back")}>
            Назад
          </Button>
        )}
        <Button
          data-tour-next=""
          aria-describedby="tour-description"
          onClick={() => (item ? tour.move("next") : tour.close())}
        >
          {item ? "Далее" : "Готово"}
        </Button>
      </div>
    </section>
  );
}
