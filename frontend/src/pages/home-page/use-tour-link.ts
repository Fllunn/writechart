import { useEffect, useState } from "react";
import type { HomePageModel } from "./use-home-page";
import type { ActiveStep } from "@/features/onboarding/steps";

// При показе строк временно меняем видимую вкладку, не меняя выбор пользователя.
export function useTourLink(page: HomePageModel, parked: boolean) {
  const { tour, selection, phone } = page;
  const { navigation } = selection;
  const step = !parked && tour.active?.step === "link" ? tour.active : undefined;
  const [picked, setPicked] = useState<ActiveStep>();
  const current = !!step && picked === step && !!selection.active;
  const showing = current && !!selection.selection;
  const [advance, setAdvance] = useState<() => void>();
  useEffect(() => {
    if (!showing || !advance) return;
    // Оставляем время увидеть выделенные строки перед открытием настроек.
    const timer = window.setTimeout(advance, 900);
    return () => window.clearTimeout(timer);
  }, [showing, advance]);
  if (!step || !navigation) return { page, showing: false };
  const guided = {
    ...navigation,
    onActivate: (block: Parameters<typeof selection.pick>[0]) => {
      setPicked(step);
      selection.pick(block, !phone);
      setAdvance(() => () => tour.move("lines-shown"));
    },
  };
  return {
    page: { ...page, selection: { ...selection, navigation: guided } },
    showing,
    reveal: current && phone && !showing ? selection.reveal : undefined,
  };
}
