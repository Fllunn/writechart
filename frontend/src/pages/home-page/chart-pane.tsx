import { ChartToolbar } from "@/features/flowchart/canvas/chart-toolbar";
import { EmptyChart, type EmptyChartState } from "@/features/flowchart/canvas/empty-chart";
import { FlowchartView } from "@/features/flowchart/canvas/flowchart-view";
import { StaleBanner } from "@/features/flowchart/canvas/stale-banner";
import type { HomePageModel } from "./use-home-page";

function emptyState(page: HomePageModel): EmptyChartState | undefined {
  const { flowchart } = page;
  if (flowchart.empty) return { kind: "empty", onSample: page.openSample };
  if (flowchart.sheets !== null) return undefined;
  const [first] = flowchart.errors;
  if (first && !flowchart.preparing) {
    return {
      kind: "error",
      message: first.message,
      onFix: () => page.goToLine(flowchart.errorLine),
    };
  }
  return { kind: "building" };
}

/** Область схемы: панель, плашка устаревшей схемы, холст или пустое состояние. */
export function ChartPane({ page }: { readonly page: HomePageModel }) {
  const { flowchart, sheets, workspace, settings, selection } = page;
  const empty = emptyState(page);
  return (
    <>
      <ChartToolbar
        state={flowchart.state}
        sheetCount={empty ? 0 : (flowchart.sheets?.length ?? 0)}
        currentSheet={sheets.current}
        onSheet={sheets.go}
        expanded={workspace.expanded}
        onToggleExpanded={workspace.toggleExpanded}
      />
      {!empty && flowchart.stale && (
        <StaleBanner onGoToError={() => page.goToLine(flowchart.errorLine)} />
      )}
      {empty ? (
        <EmptyChart state={empty} />
      ) : (
        <FlowchartView
          key={page.code.language}
          viewport={sheets.viewportRef}
          onUserZoom={
            page.tour.active?.step === "zoom" && flowchart.exportable
              ? () => page.tour.move("zoom-finished")
              : undefined
          }
          sheets={flowchart.sheets}
          stale={flowchart.stale}
          splitSheets={flowchart.splitSheets}
          navigation={selection.navigation}
          grid={settings.settings.grid}
          onCurrentSheet={sheets.setCurrent}
          onSheetKey={sheets.step}
          onBlankClick={selection.clear}
        />
      )}
    </>
  );
}
