import tinosCyrillicExt from "@fontsource/tinos/files/tinos-cyrillic-ext-400-normal.woff2?inline";
import tinosCyrillic from "@fontsource/tinos/files/tinos-cyrillic-400-normal.woff2?inline";
import tinosGreekExt from "@fontsource/tinos/files/tinos-greek-ext-400-normal.woff2?inline";
import tinosGreek from "@fontsource/tinos/files/tinos-greek-400-normal.woff2?inline";
import tinosHebrew from "@fontsource/tinos/files/tinos-hebrew-400-normal.woff2?inline";
import tinosLatinExt from "@fontsource/tinos/files/tinos-latin-ext-400-normal.woff2?inline";
import tinosLatin from "@fontsource/tinos/files/tinos-latin-400-normal.woff2?inline";
import tinosVietnamese from "@fontsource/tinos/files/tinos-vietnamese-400-normal.woff2?inline";
import tinosLicense from "@fontsource/tinos/LICENSE?raw";
import unicodeRanges from "@fontsource/tinos/unicode.json";

const svgNamespace = "http://www.w3.org/2000/svg";

// Порядок диапазонов совпадает с @fontsource/tinos/400.css в предпросмотре.
const embeddedFonts = [
  ["cyrillic-ext", tinosCyrillicExt],
  ["cyrillic", tinosCyrillic],
  ["greek-ext", tinosGreekExt],
  ["greek", tinosGreek],
  ["hebrew", tinosHebrew],
  ["vietnamese", tinosVietnamese],
  ["latin-ext", tinosLatinExt],
  ["latin", tinosLatin],
] as const;

const fontStyles = embeddedFonts
  .map(
    ([subset, font]) =>
      `@font-face { font-family: Tinos; font-style: normal; font-weight: 400; src: url(${font}) format('woff2'); unicode-range: ${unicodeRanges[subset]}; }`,
  )
  .join("\n");

/** Собирает автономную копию уже очищенного SVG листа. */
export function prepareExportSvg(cleanSvg: string): SVGSVGElement {
  // DOMPurify сериализует разметку как HTML, где допустимы сущности вроде &nbsp;.
  const document = new DOMParser().parseFromString(cleanSvg, "text/html");
  const svg = document.body.firstElementChild;
  if (!(svg instanceof SVGSVGElement)) throw new Error("Не найден SVG листа");

  const viewBox = svg.getAttribute("viewBox")?.trim().split(/\s+/).map(Number) ?? [];
  const [x, y, width, height] = viewBox;
  if (viewBox.length !== 4 || !viewBox.every(Number.isFinite) || width <= 0 || height <= 0) {
    throw new Error("Некорректные границы SVG листа");
  }

  const background = document.createElementNS(svgNamespace, "rect");
  background.setAttribute("x", String(x));
  background.setAttribute("y", String(y));
  background.setAttribute("width", String(width));
  background.setAttribute("height", String(height));
  background.setAttribute("fill", "#fff");

  const style = document.createElementNS(svgNamespace, "style");
  style.textContent = fontStyles;
  const license = document.createElementNS(svgNamespace, "metadata");
  license.textContent = tinosLicense;
  svg.prepend(license, style, background);
  return svg;
}
