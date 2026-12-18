// SVG листа → PNG через resvg: только шрифты из fonts/, без системных, плотность как на сайте.
import { Resvg } from "@resvg/resvg-js";
import { printDpi, withPrintDensity } from "./png-density.ts";

const millimetersPerInch = 25.4;
// Как у PNG-экспорта сайта: больше холст браузера не даёт, а сервер бережёт память.
const maxSide = 16_384;
const maxArea = 32_000_000;

/** Размер PNG листа в пикселях при 300 dpi или `null`, если лист слишком большой. */
export function pngSize(widthMm: number, heightMm: number) {
  const width = Math.round((widthMm * printDpi) / millimetersPerInch);
  const height = Math.round((heightMm * printDpi) / millimetersPerInch);
  const fits = [width, height].every((side) => side >= 1 && side <= maxSide);
  return fits && width * height <= maxArea ? { width, height } : null;
}

export type PngRenderer = (svg: string, widthMm: number) => Uint8Array;

export function createPngRenderer(fontFiles: readonly string[]): PngRenderer {
  const font = { loadSystemFonts: false, fontFiles: [...fontFiles], defaultFontFamily: "Tinos" };
  return (svg, widthMm) => {
    const width = Math.round((widthMm * printDpi) / millimetersPerInch);
    const png = new Resvg(svg, { font, fitTo: { mode: "width", value: width }, background: "#fff" })
      .render()
      .asPng();
    return withPrintDensity(png);
  };
}
