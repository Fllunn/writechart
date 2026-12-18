import { Invitation } from "@/features/onboarding/invitation";
import { TourCard } from "@/features/onboarding/tour-card";
import { TourLayer } from "@/features/onboarding/tour-layer";
import type { HomePageModel } from "./use-home-page";
import { chartPaneId, codePaneId } from "@/features/workspace/workspace-layout";

export function PageTour({
  page,
  reveal,
  showing,
}: {
  readonly page: HomePageModel;
  readonly reveal?: (() => void) | undefined;
  readonly showing?: boolean;
}) {
  const { tour, phone } = page;
  if (!tour.active && !tour.finished) return <Invitation tour={tour} />;
  if (tour.dialogOpen) return null;
  const available = page.flowchart.exportable;
  const step = tour.active?.step;
  const id = showing ? "code" : step === "zoom" && !available ? "chart" : (step ?? "help");
  return (
    <TourLayer
      docked={phone && (id === "code" || id === "chart" || id === "link")}
      targetId={
        id === "chart" || id === "link" ? chartPaneId : phone && id === "code" ? codePaneId : id
      }
    >
      <TourCard tour={tour} phone={phone} available={available} reveal={reveal} />
    </TourLayer>
  );
}
