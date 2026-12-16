import type { FlowchartSheet } from "@writechart/core/flowchart";
import DOMPurify from "dompurify";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { FlowchartImageFormat } from "../export/download-sheet";
import { DrawioExportButton } from "../export/drawio-export-button";
import { GridPaper } from "./grid-paper";
import { pageSize } from "./page-grid";
import type { BlockNavigation } from "../navigation/use-block-navigation";
import type { ExportDrawio } from "../engine/use-flowchart";
import { ZoomViewport } from "../zoom/zoom-viewport";

interface FlowchartViewProps {
  readonly splitSheets?: boolean;
  readonly preparing: boolean;
  /** Листы схемы из ядра; `null` — схемы ещё нет. */
  readonly sheets: readonly FlowchartSheet[] | null;
  /** Схема от прежнего кода: в текущем ошибка. */
  readonly stale: boolean;
  readonly exportDrawio?: ExportDrawio | null;
  readonly updating?: boolean;
  readonly navigation?: BlockNavigation;
}

const sanitize = (svg: string) =>
  DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true },
    FORBID_TAGS: ["a", "image", "use", "feimage", "style"],
    FORBID_ATTR: ["href", "xlink:href", "src", "style"],
  });

const formats = ["svg", "png"] as const;

/**
 * Схема на странице: листы один под другим. SVG ядра проходит DOMPurify — второй слой к белому
 * списку строителя. Масштаб просмотра не изменяет данные листов для скачивания.
 */
export function FlowchartView({
  sheets,
  stale,
  preparing,
  splitSheets = true,
  exportDrawio,
  updating,
  navigation,
}: FlowchartViewProps) {
  const [exportingPng, setExportingPng] = useState(false);
  const [exportError, setExportError] = useState("");
  const clean = useMemo(
    () => (sheets ?? []).map((sheet) => ({ ...sheet, svg: sanitize(sheet.svg) })),
    [sheets],
  );
  const widest = Math.max(0, ...clean.map((sheet) => sheet.width));
  const pages = useMemo(
    () => clean.map((sheet) => ({ sheet, page: pageSize(sheet, splitSheets) })),
    [clean, splitSheets],
  );
  const paperWidth = Math.max(0, ...pages.map(({ page }) => page.width));
  const exportUnavailable = stale || preparing || updating === true;

  async function exportSheet(sheet: FlowchartSheet, format: FlowchartImageFormat, number?: number) {
    if (exportUnavailable || (format === "png" && exportingPng)) return;
    setExportError("");
    if (format === "png") setExportingPng(true);
    try {
      const { downloadSheet } = await import("../export/download-sheet");
      if ((await downloadSheet(sheet, format, number)) === "png-too-large") {
        setExportError(
          "Схема слишком большая для PNG. Скачайте SVG или включите «Разбивать на листы».",
        );
      }
    } catch {
      setExportError(`Не удалось скачать ${format.toUpperCase()}. Попробуйте ещё раз.`);
    } finally {
      if (format === "png") setExportingPng(false);
    }
  }

  function renderDownloads(sheet: FlowchartSheet, index: number) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        {clean.length > 1 && <p className="text-sm text-muted-foreground">Лист {index + 1}</p>}
        <div className="flex flex-wrap gap-1">
          {formats.map((format) => {
            const label = `Скачать ${format.toUpperCase()}`;
            const number = clean.length > 1 ? index + 1 : undefined;
            return (
              <button
                key={format}
                type="button"
                aria-label={number === undefined ? undefined : `${label}, лист ${number}`}
                className="rounded-md border bg-background px-2 py-1 text-xs text-foreground enabled:hover:bg-accent disabled:opacity-50"
                disabled={exportUnavailable || (format === "png" && exportingPng)}
                onClick={() => void exportSheet(sheet, format, number)}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <figure
      aria-label="Блок-схема"
      className="relative min-h-80 min-w-0 overflow-auto rounded-md border bg-slate-100 p-4"
    >
      {preparing ? (
        <output className="block text-sm text-muted-foreground">
          Подготавливаем построение схемы…
        </output>
      ) : null}
      {stale && (
        <figcaption className="mb-2 w-fit rounded-sm bg-amber-100 px-2 py-1 text-sm font-medium text-amber-900">
          схема устарела
        </figcaption>
      )}
      {clean.length > 0 && (
        <DrawioExportButton prepare={exportUnavailable ? null : (exportDrawio ?? null)} />
      )}
      {exportingPng && (
        <output className="mb-2 block text-sm text-muted-foreground">Подготавливаем PNG…</output>
      )}
      {exportError && (
        <p role="alert" className="mb-2 text-sm text-destructive">
          {exportError}
        </p>
      )}
      {pages.length === 1 && (
        <div className="mx-auto mb-2 w-full" style={{ maxWidth: `${paperWidth}mm` }}>
          {renderDownloads(pages[0].sheet, 0)}
        </div>
      )}
      <ZoomViewport paperWidth={paperWidth} count={pages.length}>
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
              aria-label={clean.length > 1 ? `Лист ${index + 1}` : undefined}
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
                {pages.length > 1 && renderDownloads(sheet, index)}
                <GridPaper sheet={sheet} page={page} sheetIndex={index} navigation={navigation} />
              </div>
            </section>
          ))}
        </div>
      </ZoomViewport>
    </figure>
  );
}
