// SVG листа для ответа вне сайта: без пометок `data-*`, которые нужны только интерфейсу сайта.

/** Строитель ядра экранирует кавычки в значениях, поэтому атрибут заканчивается первой `"`. */
export function stripDataAttributes(svg: string): string {
  return svg.replaceAll(/ data-[a-z-]+="[^"]*"/g, "");
}
