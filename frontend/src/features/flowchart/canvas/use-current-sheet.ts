// Текущий лист — лист с наибольшей видимой площадью в области (design, решение 5).
import { useEffect, useState, type RefObject } from "react";
import { measure, size } from "../zoom/sheet-boxes";
import { visiblePage } from "../zoom/zoom-geometry";

/**
 * Индекс текущего листа с 0; следит за прокруткой области и размером окна. Масштаб и вписывание
 * сдвигают прокрутку, поэтому тоже обновляют лист.
 */
export function useCurrentSheet(viewport: RefObject<HTMLElement | null>, count: number) {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const node = viewport.current;
    if (!node || count === 0) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const boxes = measure(node);
      setCurrent(boxes.length ? visiblePage(boxes, size(node)) : 0);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    node.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      node.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [viewport, count]);
  return Math.min(current, Math.max(0, count - 1));
}
