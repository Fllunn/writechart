import "./canvas.css";
import type { FlowchartSheet } from "@writechart/core/flowchart";
import { useMemo, type Ref } from "react";
import { cn } from "@/lib/utils";
import type { BlockNavigation } from "../navigation/use-block-navigation";
import { ZoomViewport, type ViewportHandle } from "../zoom/zoom-viewport";
import { GridPaper } from "./grid-paper";
import { pageSize } from "./page-grid";
import { sanitizeSvg } from "./sanitize";

interface FlowchartViewProps {
  readonly onUserZoom?: (() => void) | undefined;
  readonly splitSheets?: boolean;
  /** Листы схемы из ядра; `null` — схемы ещё нет. */
  readonly sheets: readonly FlowchartSheet[] | null;
  /** Схема от прежнего кода: в текущем ошибка. */
  readonly stale: boolean;
  readonly navigation?: BlockNavigation;
  /** Сетка на листах. */
  readonly grid?: boolean;
  readonly onCurrentSheet?: (index: number) => void;
  readonly onSheetKey?: (direction: 1 | -1) => void;
  readonly onBlankClick?: () => void;
  /** Управление областью просмотра: переход к листу. */
  readonly viewport?: Ref<ViewportHandle>;
}

/**
 * Схема на странице: листы один под другим. SVG ядра проходит DOMPurify — второй слой к белому
 * списку строителя. Масштаб просмотра не изменяет данные листов для скачивания.
 */
export function FlowchartView(props: FlowchartViewProps) {
  const { sheets, stale, splitSheets = true, navigation, grid = false, viewport } = props;
  const clean = useMemo(
    () => (sheets ?? []).map((sheet) => ({ ...sheet, svg: sanitizeSvg(sheet.svg) })),
    [sheets],
  );
  const widest = Math.max(0, ...clean.map((sheet) => sheet.width));
  const pages = useMemo(
    () => clean.map((sheet) => ({ sheet, page: pageSize(sheet, splitSheets) })),
    [clean, splitSheets],
  );
  const paperWidth = Math.max(0, ...pages.map(({ page }) => page.width));
  const several = pages.length > 1;

  return (
    <figure
      aria-label="Блок-схема"
      className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-canvas"
    >
      <ZoomViewport
        ref={viewport}
        onUserZoom={props.onUserZoom}
        paperWidth={paperWidth}
        count={pages.length}
        onCurrentSheet={props.onCurrentSheet}
        onSheetKey={props.onSheetKey}
        onBlankClick={props.onBlankClick}
      >
        <div
          data-testid="flowchart-svg"
          className={cn(
            "mx-auto flex flex-col items-center gap-6 transition-opacity",
            stale && "opacity-40",
          )}
          // Рисунки сохраняют относительные размеры внутри общего масштаба бумаги.
          style={{
            maxWidth: `${widest}mm`,
            minWidth: paperWidth ? `${(widest / paperWidth) * 100}%` : undefined,
            width: paperWidth ? `${(widest / paperWidth) * 100}%` : undefined,
          }}
        >
          {pages.map(({ sheet, page }, index) => (
            <section
              key={index}
              aria-label={several ? `Лист ${index + 1}` : undefined}
              data-testid="flowchart-sheet"
              className="flex flex-col items-center"
              // Доля ширины самого широкого листа: все листы уменьшаются в одно и то же число раз.
              style={{ width: `${(sheet.width / widest) * 100}%` }}
            >
              <div
                data-page-content=""
                className="flex flex-col gap-2"
                style={{ width: `${(page.width / sheet.width) * 100}%` }}
              >
                {several && <p className="text-sm text-muted-foreground">Лист {index + 1}</p>}
                <GridPaper
                  sheet={sheet}
                  page={page}
                  sheetIndex={index}
                  navigation={navigation}
                  grid={grid}
                />
              </div>
            </section>
          ))}
        </div>
      </ZoomViewport>
    </figure>
  );
}
