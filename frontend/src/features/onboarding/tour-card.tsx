import { X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { steps } from "./steps";
import type { Tour } from "./use-tour";

const unavailable: Partial<Record<(typeof steps)[number]["id"], string>> = {
  chart: "После ввода корректного кода здесь появится блок-схема.",
  zoom: "Когда схема будет готова, её можно будет увеличить, уменьшить или вписать в область просмотра.",
  link: "Когда схема будет готова, нажмите на блок, чтобы найти его строки в коде.",
  export: "Когда блок-схема будет построена, её можно будет скачать.",
};

// Enter активирует обычную кнопку. При переходе пользователя в поле или меню
// не перехватываем клавишу и не возвращаем фокус принудительно.
function useNextFocus(step: Tour["active"]) {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const button = ref.current;
    if (!button) return;
    const focus = () => button.focus({ preventScroll: true });
    focus();
    // Меню и диалог назначают начальный фокус после монтирования портала.
    const controller = new AbortController();
    const options = { signal: controller.signal, capture: true };
    const stop = () => controller.abort();
    document.addEventListener("keydown", stop, options);
    document.addEventListener("pointerdown", stop, options);
    document.addEventListener(
      "focusin",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element) || target === button) return;
        if (
          target.closest("[data-guided-menu]") ||
          button.closest('[role="dialog"]')?.contains(target)
        ) {
          queueMicrotask(() => {
            if (!controller.signal.aborted && document.activeElement === target) focus();
          });
        }
      },
      options,
    );
    return stop;
  }, [step]);
  return ref;
}

export function TourCard({
  tour,
  phone,
  available = true,
  reveal,
}: {
  readonly tour: Tour;
  readonly phone: boolean;
  readonly available?: boolean;
  readonly reveal?: (() => void) | undefined;
}) {
  const next = useNextFocus(tour.active);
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
        <p className="mt-2 leading-5 text-muted-foreground">
          {item && !available ? (unavailable[item.id] ?? text) : text}
        </p>
        {tour.explanation && <p className="mt-2 text-sm">{tour.explanation}</p>}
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
      {reveal && (
        <Button variant="secondary" className="mt-2" onClick={reveal}>
          Показать в коде
        </Button>
      )}
      <div className="mt-4 flex justify-end gap-2">
        {index > 0 && (
          <Button variant="ghost" onClick={() => tour.move("back")}>
            Назад
          </Button>
        )}
        <Button
          ref={next}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.repeat) event.preventDefault();
          }}
          aria-disabled={tour.waiting || undefined}
          aria-describedby="tour-description"
          onClick={() => (item ? tour.move("next") : tour.close())}
        >
          {item ? "Далее" : "Готово"}
        </Button>
      </div>
    </section>
  );
}
