// Замер листов в области просмотра: общий для масштаба и текущего листа (design, решение 5).
import type { Box } from "./zoom-geometry";

export const paperSelector = "[data-page-content] > :last-child";

/** Прямоугольники бумаги листов относительно видимой области. */
export function measure(node: HTMLElement): Box[] {
  const origin = node.getBoundingClientRect();
  return Array.from(node.querySelectorAll(paperSelector), (paper) => {
    const { left, top, width, height } = paper.getBoundingClientRect();
    return { x: left - origin.left, y: top - origin.top, width, height };
  });
}

export function size(node: HTMLElement) {
  return { width: node.clientWidth, height: node.clientHeight };
}

/** Высота подписи «Лист N» над бумагой с отступом; один лист без подписи — 0. */
export function headerHeight(node: HTMLElement) {
  const row = node.querySelector<HTMLElement>(
    "[data-page-content] > :first-child:not(:only-child)",
  );
  return row ? (row.offsetHeight || 28) + 8 : 0;
}

/** Прокрутить к началу листа (вместе с подписью «Лист N») без смены масштаба. */
export function scrollToSheet(node: HTMLElement, index: number) {
  const box = measure(node)[index];
  if (box) node.scrollTop += box.y - headerHeight(node);
}
