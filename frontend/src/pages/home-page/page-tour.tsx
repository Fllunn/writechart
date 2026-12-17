import { Invitation } from "@/features/onboarding/invitation";
import { TourCard } from "@/features/onboarding/tour-card";
import { TourLayer } from "@/features/onboarding/tour-layer";
import type { HomePageModel } from "./use-home-page";
import { chartPaneId, codePaneId } from "@/features/workspace/workspace-layout";
import { useLayoutEffect, useRef } from "react";
export function PageTour({ page }: { readonly page: HomePageModel }) {
  const { tour, phone } = page;
  const running = !!tour.active || !!tour.finished;
  const previous = useRef(false);
  useLayoutEffect(() => {
    if (previous.current && !running) {
      const handle = requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[data-tour-target="help"]')?.focus(),
      );
      previous.current = false;
      return () => cancelAnimationFrame(handle);
    }
    previous.current = running;
  }, [running]);
  if (!tour.active && !tour.finished) return <Invitation tour={tour} />;
  if (tour.dialogOpen) return null;
  const id = tour.active?.step ?? "help";
  return (
    <TourLayer
      docked={phone && (id === "code" || id === "chart" || id === "link")}
      targetId={
        id === "chart" || id === "link" ? chartPaneId : phone && id === "code" ? codePaneId : id
      }
    >
      <TourCard tour={tour} phone={phone} />
    </TourLayer>
  );
}
