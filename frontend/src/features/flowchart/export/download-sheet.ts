import type { FlowchartSheet } from "@writechart/core/flowchart";
import { withPngPrintDensity } from "./png-density";
import { calculatePngSize, rasterizePng } from "./png-image";
import { prepareExportSvg } from "./svg-image";

export type FlowchartImageFormat = "svg" | "png";

function downloadFile(file: Blob, filename: string): void {
  const urlApi = URL;
  const url = urlApi.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    // Браузеру нужно время, чтобы начать скачивание до освобождения URL.
    setTimeout(() => urlApi.revokeObjectURL(url), 1000);
  }
}

export async function downloadSheet(
  sheet: FlowchartSheet,
  format: FlowchartImageFormat,
  sheetNumber?: number,
): Promise<"downloaded" | "png-too-large"> {
  const rasterSize = format === "png" ? calculatePngSize(sheet) : undefined;
  if (rasterSize === null) return "png-too-large";

  const svg = prepareExportSvg(sheet.svg);
  let file: Blob;
  if (rasterSize) {
    const png = await rasterizePng(svg, rasterSize);
    const bytes = withPngPrintDensity(new Uint8Array(await png.arrayBuffer()));
    file = new Blob([bytes], { type: "image/png" });
  } else {
    file = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
  }

  const base = sheetNumber === undefined ? "writechart" : `writechart-sheet-${sheetNumber}`;
  downloadFile(file, `${base}.${format}`);
  return "downloaded";
}
