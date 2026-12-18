// Меню «Экспорт» в шапке: название схемы, SVG и PNG текущего листа, draw.io всех листов.
import type { FlowchartSheet } from "@writechart/core/flowchart";
import { Blocks, Download, FileCode2, FileImage, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { AppMenu, Caret, menuItemClass } from "@/components/app-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { downloadFile } from "@/lib/download-file";
import { fileName } from "@/lib/file-name";
import { sanitizeSvg } from "../canvas/sanitize";
import type { ExportDrawio } from "../engine/use-flowchart";
import { ExportName } from "./export-name";

type Format = "svg" | "png" | "drawio";

interface ExportMenuProps {
  readonly onSuccess?: () => void;
  readonly guided?: boolean;
  /** Листы готовой схемы (SVG ядра). */
  readonly sheets: readonly FlowchartSheet[] | null;
  /** Текущий лист с 0. */
  readonly current: number;
  /** Схема готова и актуальна. */
  readonly available: boolean;
  readonly exportDrawio: ExportDrawio | null;
  readonly title: string;
  readonly onRename: (title: string) => void;
  readonly onNotice: (message: string, tone?: "error") => void;
}

const formatNames = { svg: "SVG", png: "PNG", drawio: "draw.io" } as const;

function useExport(props: ExportMenuProps) {
  const { sheets, current, exportDrawio, title, onNotice } = props;
  const [busy, setBusy] = useState(false);
  const count = sheets?.length ?? 0;
  const sheetLabel = `Лист ${current + 1} из ${count}`;

  async function sheetFile(format: "svg" | "png") {
    const sheet = sheets?.[current];
    if (!sheet) return false;
    const { downloadSheet } = await import("./download-sheet");
    const clean = { ...sheet, svg: sanitizeSvg(sheet.svg) };
    const result = await downloadSheet(clean, format, count > 1 ? current + 1 : undefined, title);
    if (result === "png-too-large") {
      onNotice(
        "Схема слишком большая для PNG. Скачайте SVG или включите «Разбивать схему на листы».",
        "error",
      );
      return false;
    }
    return true;
  }
  async function drawioFile() {
    const xml = await exportDrawio?.();
    // null — предпросмотр сменился во время подготовки: прежний ответ не скачивается.
    if (xml === null || xml === undefined) return false;
    downloadFile(
      new Blob([xml], { type: "application/vnd.jgraph.mxfile" }),
      fileName(title, "drawio"),
    );
    return true;
  }
  async function save(format: Format) {
    if (busy || !props.available) return;
    setBusy(true);
    try {
      if (await (format === "drawio" ? drawioFile() : sheetFile(format))) {
        const scope = format === "drawio" ? (count > 1 ? "все листы" : sheetLabel) : sheetLabel;
        onNotice(`Скачивание началось: ${formatNames[format]}, ${scope.toLowerCase()}.`);
        props.onSuccess?.();
      }
    } catch {
      onNotice(`Не удалось скачать ${formatNames[format]}. Попробуйте ещё раз.`, "error");
    } finally {
      setBusy(false);
    }
  }
  return { busy, count, sheetLabel, save };
}

export function ExportMenu(props: ExportMenuProps) {
  const { busy, count, sheetLabel, save } = useExport(props);
  const [draft, setDraft] = useState<string | null>(null);
  function finishRename() {
    const name = draft?.trim();
    if (name && name !== props.title) props.onRename(name);
    setDraft(null);
  }
  const disabled = busy || !props.available || count === 0;
  const scope = (label: string) =>
    count > 1 && <small className="ml-auto pl-3 text-xs text-muted-foreground">{label}</small>;
  return (
    <AppMenu
      name="Экспорт схемы"
      guided={props.guided && props.available && count > 0}
      align="end"
      highlightOnHover={draft === null}
      onOpenChange={(open) => !open && finishRename()}
      className="w-[min(268px,calc(100vw-20px))]"
      trigger={
        <Button
          size="lg"
          aria-label="Экспорт"
          data-tour-target="export"
          aria-busy={busy}
          disabled={disabled}
          className="ml-1.75 h-9.5 gap-2.25 px-3.5 font-semibold shadow-[0_2px_3px_#2949da26] hover:bg-[#304cdf] aria-expanded:bg-[#304cdf] max-[760px]:ml-1 max-[760px]:px-3"
        >
          {busy ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Download data-icon="inline-start" />
          )}
          Экспорт
          <Caret />
        </Button>
      }
    >
      <ExportName title={props.title} draft={draft} onDraft={setDraft} onFinish={finishRename} />
      <DropdownMenuSeparator className="-mx-1.5 my-1.25" />
      <DropdownMenuGroup>
        <DropdownMenuItem className={menuItemClass} onClick={() => void save("svg")}>
          <FileCode2 />
          SVG
          {scope(sheetLabel)}
        </DropdownMenuItem>
        <DropdownMenuItem className={menuItemClass} onClick={() => void save("png")}>
          <FileImage />
          PNG
          {scope(sheetLabel)}
        </DropdownMenuItem>
        <DropdownMenuItem
          className={menuItemClass}
          disabled={props.exportDrawio === null}
          onClick={() => void save("drawio")}
        >
          <Blocks />
          draw.io
          {scope("Все листы")}
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </AppMenu>
  );
}
