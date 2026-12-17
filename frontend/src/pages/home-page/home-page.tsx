// Все наборы Tinos 400 с unicode-range: браузер качает только нужные (латиница, кириллица).
import "@fontsource/tinos/400.css";
import { Notice } from "@/features/workspace/notice";
import { PageTour } from "./page-tour";
import { Topbar } from "@/features/workspace/topbar";
import { WorkspaceLayout } from "@/features/workspace/workspace-layout";
import { ChartPane } from "./chart-pane";
import { CodePane } from "./code-pane";
import { PageActions } from "./page-actions";
import { useHomePage } from "./use-home-page";

export function HomePage() {
  const page = useHomePage();
  const { workspace, notice, settings } = page;
  const step = page.tour.active?.step;
  const codeStep = step === "code" || step === "language" || step === "examples";
  const chartStep = step === "chart" || step === "link" || step === "zoom";
  return (
    <WorkspaceLayout
      topbar={<Topbar actions={<PageActions page={page} />} />}
      code={<CodePane page={page} />}
      chart={<ChartPane page={page} />}
      notice={
        <>
          <PageTour page={page} />
          <Notice
            notice={notice.notice}
            onDismiss={notice.dismiss}
            onPause={notice.pause}
            onResume={notice.resume}
          />
        </>
      }
      phone={page.phone}
      tab={codeStep ? "code" : chartStep ? "chart" : workspace.tab}
      onTab={workspace.setTab}
      expanded={!codeStep && workspace.expanded}
      onCollapse={() => workspace.setExpanded(false)}
      codeError={page.flowchart.state === "error"}
      ratio={settings.settings.splitRatio}
      onRatio={(splitRatio) => settings.update({ splitRatio })}
    />
  );
}
