// Панель области схемы: заголовок, статус, листы, развёртывание.
import { Maximize, Minimize, Workflow } from "lucide-react";
import { IconButton, Rule } from "@/components/app-menu";
import { ChartStatus, type ChartState } from "./chart-status";
import { SheetPager } from "./sheet-pager";

interface ChartToolbarProps {
  readonly state: ChartState;
  readonly sheetCount: number;
  readonly currentSheet: number;
  readonly onSheet: (index: number) => void;
  readonly expanded: boolean;
  readonly onToggleExpanded: () => void;
}

export function ChartToolbar(props: ChartToolbarProps) {
  const { expanded } = props;
  return (
    <div className="flex h-14.5 flex-none items-center gap-3.75 border-b bg-white px-6 text-[#485166] select-none @max-[565px]:gap-2.25 @max-[565px]:pr-2.75 @max-[565px]:pl-3.75 max-[760px]:h-13">
      <h2 className="flex items-center gap-2.25 text-[15px] font-semibold tracking-[-0.012em] whitespace-nowrap text-[#22293a] @max-[565px]:text-sm">
        <Workflow aria-hidden="true" className="size-4.75 text-[#465066] @max-[403px]:hidden" />
        Блок-схема
      </h2>
      <ChartStatus state={props.state} />
      <div className="ml-auto flex items-center">
        <SheetPager count={props.sheetCount} current={props.currentSheet} onGo={props.onSheet} />
        {props.sheetCount > 1 && <Rule className="mr-3 ml-2.5 h-4.75! @max-[565px]:mx-1.75" />}
        <IconButton
          label={expanded ? "Свернуть схему" : "Развернуть схему"}
          className="text-[#485166] max-[760px]:h-10 max-[760px]:min-w-8.75"
          onClick={props.onToggleExpanded}
        >
          {expanded ? <Minimize /> : <Maximize />}
        </IconButton>
      </div>
    </div>
  );
}
