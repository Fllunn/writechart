const margin = 12;
const gap = 16;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export function position(
  card: HTMLElement,
  ring: HTMLElement,
  goal: HTMLElement | null,
  targetId: string,
) {
  const rect = goal?.getBoundingClientRect() ?? new DOMRect();
  Object.assign(ring.style, {
    left: rect.left + "px",
    top: rect.top + "px",
    width: rect.width + "px",
    height: rect.height + "px",
  });
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = rect.left - gap - margin;
  const right = vw - rect.right - gap - margin;
  // Если рядом с большой панелью немного тесно, сужаем карточку, не закрывая цель.
  const available = Math.max(left, right);
  card.style.width = Math.min(336, available >= 264 ? available : 336) + "px";
  const width = card.offsetWidth;
  const height = card.offsetHeight;
  const cx = rect.left + rect.width / 2;
  // На первом шаге выравниваем карточку по началу поля кода.
  const cy = rect.top + (targetId === "code" ? height : rect.height) / 2;
  const maxY = vh - margin - height;
  const x = clamp(cx - width / 2, margin, vw - margin - width);
  const y = clamp(cy - height / 2, margin, maxY);
  const above = rect.top - gap - height;
  const below = rect.bottom + gap;
  const side = left >= width ? "left" : "right";
  const beside = side === "left" ? rect.left - gap - width : rect.right + gap;
  const hasTarget = rect.width > 0 && rect.height > 0;
  if (!hasTarget) return place(card, "none", (vw - width) / 2, maxY, 0);
  if (targetId === "zoom" && left < width && above >= margin)
    return place(card, "above", x, above, cx - x);
  if (vw <= 760 && below <= maxY) return place(card, "below", x, maxY, cx - x);
  if (targetId === "help" && below <= maxY) return place(card, "below", x, below, cx - x);
  if (available >= width && vw > 760) return place(card, side, beside, y, cy - y);
  if (below <= maxY) return place(card, "below", x, below, cx - x);
  if (above >= margin) return place(card, "above", x, above, cx - x);
  // Нет места для указателя без перекрытия цели.
  place(card, "none", x, maxY, 0);
}

function place(card: HTMLElement, side: string, x: number, y: number, offset: number) {
  const horizontal = side === "above" || side === "below";
  const size = horizontal ? card.offsetWidth : card.offsetHeight;
  card.dataset.side = side;
  card.style.left = x + "px";
  card.style.top = y + "px";
  card.style.setProperty("--pointer", clamp(offset, 24, size - 24) + "px");
}
