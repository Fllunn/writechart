// Каркас страницы: шапка, области кода и схемы. На широком экране — рядом с разделителем,
// до 760 px — вкладки «Код» и «Схема» с обеими областями в DOM (design, решения 8 и 9).
import { Braces, Workflow } from "lucide-react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { popupLayerId } from "@/lib/popup-layer";
import { SplitDivider } from "./split-divider";
import type { WorkspaceTab } from "./use-workspace";

export const codePaneId = "code-pane";
export const chartPaneId = "chart-pane";

interface WorkspaceLayoutProps {
  readonly parked?: boolean;
  readonly topbar: ReactNode;
  readonly code: ReactNode;
  readonly chart: ReactNode;
  readonly notice?: ReactNode;
  readonly phone: boolean;
  readonly tab: WorkspaceTab;
  readonly onTab: (tab: WorkspaceTab) => void;
  readonly expanded: boolean;
  readonly onCollapse: () => void;
  /** В коде ошибка: отметка на вкладке «Код». */
  readonly codeError: boolean;
  readonly ratio: number;
  readonly onRatio: (ratio: number) => void;
}

const pane = "relative flex min-h-0 min-w-0 flex-col max-[760px]:flex-1";

function PhoneTabs({ codeError }: Pick<WorkspaceLayoutProps, "codeError">) {
  const trigger =
    "h-full flex-none gap-1.75 rounded-none border-none px-3 text-sm font-medium text-[#606a81] after:bottom-0! after:h-0.75! after:rounded-xs after:bg-primary! data-active:text-[#304de3]";
  return (
    <TabsList
      variant="line"
      aria-label="Рабочая область"
      className="h-11! w-full flex-none justify-start rounded-none border-b bg-white px-3 py-0"
    >
      <TabsTrigger value="code" aria-controls={codePaneId} className={trigger}>
        <Braces />
        Код
        {codeError && (
          <svg
            role="img"
            aria-label="Ошибка"
            viewBox="0 0 8 8"
            className="size-1.75! text-destructive"
          >
            <circle cx="4" cy="4" r="4" fill="currentColor" />
          </svg>
        )}
      </TabsTrigger>
      <TabsTrigger value="chart" aria-controls={chartPaneId} className={trigger}>
        <Workflow />
        Схема
      </TabsTrigger>
    </TabsList>
  );
}

export function WorkspaceLayout(props: WorkspaceLayoutProps) {
  const { phone, tab, expanded, onCollapse } = props;
  const codeHidden = expanded || (phone && tab !== "code");
  const chartHidden = phone && tab !== "chart" && !expanded;
  const style = { "--ratio": `${props.ratio}%` } as CSSProperties;
  // Escape сворачивает схему, только если нажат внутри её области в DOM: события меню
  // и диалогов в портале React поднимает по дереву компонентов (design, решение 8).
  function onChartKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || !expanded || event.defaultPrevented) return;
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
    event.preventDefault();
    onCollapse();
  }
  return (
    <div
      className={`flex h-dvh flex-col overflow-hidden ${props.parked ? "invisible fixed inset-0" : ""}`}
      aria-hidden={props.parked || undefined}
      inert={props.parked}
      data-expanded={expanded}
    >
      {props.topbar}
      <Tabs
        value={tab}
        onValueChange={(value) => props.onTab(value === "chart" ? "chart" : "code")}
        className="min-h-0 flex-1 gap-0"
        render={<main />}
      >
        {phone && !expanded && <PhoneTabs codeError={props.codeError} />}
        <div
          className="relative flex min-h-0 flex-1 [--left:clamp(340px,var(--ratio),100%-340px)]"
          style={style}
        >
          <TabsContent
            keepMounted
            value="code"
            id={props.parked ? "parked-code" : codePaneId}
            role={phone ? "tabpanel" : "region"}
            aria-label="Код"
            hidden={codeHidden}
            inert={codeHidden}
            className={`${pane} flex-[0_0_var(--left)] bg-ink text-[#e8ecf7] [color-scheme:dark] [container-type:inline-size] max-[760px]:basis-auto`}
          >
            {props.code}
          </TabsContent>
          {!phone && !expanded && (
            <SplitDivider
              ratio={props.ratio}
              onChange={props.onRatio}
              controls={`${codePaneId} ${chartPaneId}`}
            />
          )}
          <TabsContent
            keepMounted
            value="chart"
            id={props.parked ? "parked-chart" : chartPaneId}
            role={phone ? "tabpanel" : "region"}
            aria-label="Схема"
            hidden={chartHidden}
            inert={chartHidden}
            className={`${pane} flex-1 bg-white [container-type:inline-size]`}
            onKeyDown={onChartKeyDown}
          >
            {props.chart}
          </TabsContent>
        </div>
      </Tabs>
      {props.notice}
      {!props.parked && <section id={popupLayerId} aria-label="Меню" />}
    </div>
  );
}
