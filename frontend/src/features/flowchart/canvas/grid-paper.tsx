import type { FlowchartSheet } from "@writechart/core/flowchart";
import { useLayoutEffect, useRef } from "react";
import { gridAnchor } from "./grid-anchor";
import { gridGeometry, type pageSize } from "./page-grid";
import { useBlockNavigation, type BlockNavigation } from "../navigation/use-block-navigation";

interface GridPaperProps {
  readonly sheet: FlowchartSheet;
  readonly page: ReturnType<typeof pageSize>;
  readonly sheetIndex?: number;
  readonly navigation?: BlockNavigation;
}

function firstBlockY(svg: SVGSVGElement) {
  let top = Infinity;
  for (const outline of svg.querySelectorAll<SVGGElement>("[data-block-id] > g:first-child")) {
    if (typeof outline.getBBox === "function") top = Math.min(top, outline.getBBox().y);
  }
  return Number.isFinite(top) ? top : 0;
}

/** Сетка принадлежит бумаге. В SVG для скачивания её нет. */
export function GridPaper({ sheet, page, sheetIndex = 0, navigation }: GridPaperProps) {
  const paper = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = paper.current;
    const svg = node?.querySelector("svg");
    if (!node || !svg) return;
    const grid = gridGeometry(
      page,
      sheet,
      svg.viewBox?.baseVal.width ?? 0,
      gridAnchor(svg),
      firstBlockY(svg),
    );
    // cqw отсчитываются от ширины бумаги, поэтому сетка следует за SVG без ResizeObserver.
    const length = (mm: number) => `${(mm / page.width) * 100}cqw`;
    node.style.aspectRatio = `${page.width} / ${grid.height}`;
    node.style.setProperty("--drawing-top", length(grid.top));
    node.style.setProperty("--cell", length(grid.step));
    node.style.setProperty("--grid-x", length(grid.x));
    node.style.setProperty("--grid-y", length(grid.y));
  }, [page, sheet]);
  useBlockNavigation(paper, sheet.svg, sheetIndex, navigation);

  return (
    <div
      ref={paper}
      data-testid="grid-paper"
      className="@container relative flex items-start justify-center overflow-hidden bg-white shadow-sm ring-1 ring-black/10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,#dce3eb_1px,transparent_1px),linear-gradient(to_bottom,#dce3eb_1px,transparent_1px)] [background-position:var(--grid-x)_var(--grid-y)] [background-size:var(--cell)_var(--cell)]"
      />
      <div
        className="relative mt-(--drawing-top) [&_svg]:h-auto [&_svg]:w-full [&_[data-block-id][role=button]]:cursor-pointer [&_[data-source-selected]]:outline-2 [&_[data-source-selected]]:outline-offset-2 [&_[data-source-selected]]:outline-blue-600"
        style={{ width: `${(sheet.width / page.width) * 100}%` }}
        // SVG очищен в FlowchartView до отображения и экспорта.
        dangerouslySetInnerHTML={{ __html: sheet.svg }}
      />
    </div>
  );
}
