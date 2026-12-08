import type { FlowchartSheet } from "@writechart/core/flowchart";

type Size = Pick<FlowchartSheet, "width" | "height">;

const printDpi = 300;
const millimetersPerInch = 25.4;
const maxCanvasSide = 16_384;
const maxCanvasArea = 32_000_000;

export function calculatePngSize(sheet: Size): Size | null {
  const width = Math.round((sheet.width * printDpi) / millimetersPerInch);
  const height = Math.round((sheet.height * printDpi) / millimetersPerInch);
  if (
    ![width, height].every((side) => side >= 1 && side <= maxCanvasSide) ||
    width * height > maxCanvasArea
  ) {
    return null;
  }
  return { width, height };
}

/** Растеризует экспортную копию SVG сразу в пикселях для печати. */
export async function rasterizePng(svg: SVGSVGElement, { width, height }: Size): Promise<Blob> {
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  const source = new XMLSerializer().serializeToString(svg);
  const imageUrl = URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }));
  const canvas = document.createElement("canvas");

  try {
    const image = new Image();
    image.src = imageUrl;
    await image.decode();

    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Не удалось создать холст для PNG");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Не удалось создать PNG"));
      }, "image/png");
    });
  } finally {
    URL.revokeObjectURL(imageUrl);
    canvas.width = 0;
    canvas.height = 0;
  }
}
