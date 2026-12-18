// Все наборы Tinos 400 с unicode-range: браузер качает только нужные (латиница, кириллица).
import "@fontsource/tinos/400.css";
import { Notice } from "@/features/workspace/notice";
import { PageTour } from "./page-tour";
import { useTourLink } from "./use-tour-link";
import { Topbar } from "@/features/workspace/topbar";
import { WorkspaceLayout } from "@/features/workspace/workspace-layout";
import { ChartPane } from "./chart-pane";
import { CodePane } from "./code-pane";
import { PageActions } from "./page-actions";
import { useHomePage, useSession, type HomePageModel } from "./use-home-page";

export function HomePage() {
  const page = useHomePage();

  return (
    <>
      {page.tour.demo && <Demo original={page} />}
      <Screen page={page} parked={page.tour.demo} />
    </>
  );
}

function Demo({ original }: { readonly original: HomePageModel }) {
  const session = useSession(original.settings, original.code.language);
  return <Screen page={{ ...session, tour: original.tour }} />;
}

// Сохраняем оригинальные редактор и холст смонтированными с прежними размерами.
function Screen({
  page,
  parked = false,
}: {
  readonly page: HomePageModel;
  readonly parked?: boolean;
}) {
  const { workspace, notice, settings } = page;
  const link = useTourLink(page, parked);
  const step = parked ? undefined : page.tour.active?.step;
  const codeStep = step === "code" || step === "language" || step === "examples";
  const chartStep = step === "chart" || step === "link" || step === "zoom";
  return (
    <WorkspaceLayout
      parked={parked}
      topbar={<Topbar actions={!parked && <PageActions page={page} />} />}
      code={<CodePane page={page} parked={parked} />}
      chart={<ChartPane page={link.page} />}
      notice={
        <>
          {!parked && <PageTour page={page} reveal={link.reveal} showing={link.showing} />}
          <Notice
            notice={notice.notice}
            onDismiss={notice.dismiss}
            onPause={notice.pause}
            onResume={notice.resume}
          />
        </>
      }
      phone={page.phone}
      tab={codeStep || link.showing ? "code" : chartStep ? "chart" : workspace.tab}
      onTab={workspace.setTab}
      expanded={!codeStep && !link.showing && workspace.expanded}
      onCollapse={() => workspace.setExpanded(false)}
      codeError={page.flowchart.state === "error"}
      ratio={settings.settings.splitRatio}
      onRatio={(splitRatio) => settings.update({ splitRatio })}
    />
  );
}
