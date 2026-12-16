import type { FlowchartSheet } from "@writechart/core/flowchart";
import { downloadFile } from "./download-file";
import { withPngPrintDensity } from "./png-density";
import { calculatePngSize, rasterizePng } from "./png-image";
import { prepareDownloadSvg } from "./svg-image";

export type FlowchartImageFormat = "svg" | "png";

export async function downloadSheet(
  sheet: FlowchartSheet,
  format: FlowchartImageFormat,
  sheetNumber?: number,
): Promise<"downloaded" | "png-too-large"> {
  const rasterSize = format === "png" ? calculatePngSize(sheet) : undefined;
  if (rasterSize === null) return "png-too-large";

  const svg = await prepareDownloadSvg(sheet.svg);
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
