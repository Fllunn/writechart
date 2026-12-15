export type Fit = "initial" | "width" | "all" | "page";
export interface Size {
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}
export type Box = Size & Point;
export const presets = [50, 75, 100, 125, 150, 200, 300, 400];

export function bounded(percent: number) {
  return Math.max(20, Math.min(400, percent));
}

export function buttonStep(percent: number, direction: 1 | -1) {
  const next = percent + direction * 10;
  return bounded(next) === next ? next : null;
}

/** Рисунок измерен при текущем масштабе. null оставляет обычную подгонку бумаги. */
export function drawingPercent(
  mode: "initial" | "page",
  view: Size,
  drawing: Size,
  current: number,
) {
  if (drawing.width <= 0 || drawing.height <= 0) return null;
  const percent = current * Math.min(view.width / drawing.width, view.height / drawing.height);
  if (mode === "initial" && percent < 100) return null;
  return mode === "initial" ? Math.min(125, percent) : bounded(percent);
}

// Размеры бумаги при 100 %. header и gap остаются неизменными при масштабировании.
export function fitPercent(
  mode: Fit,
  view: Size,
  pages: readonly Size[],
  index: number,
  header: number,
  gap: number,
) {
  const selected = mode === "page" ? pages.slice(index, index + 1) : pages;
  const width = view.width / Math.max(...selected.map((p) => p.width));
  const stack = mode === "all" ? selected : selected.slice(0, 1);
  const space = view.height - stack.length * header - (stack.length - 1) * gap;
  const height = space / stack.reduce((sum, page) => sum + page.height, 0);
  if (mode === "initial") {
    const ratio = height >= 1 ? Math.min(width, height) : width;
    return bounded(Math.min(125, ratio * 100));
  }
  return bounded(100 * (mode === "width" ? width : Math.min(width, height)));
}

function overlap(start: number, length: number, limit: number) {
  return Math.max(0, Math.min(start + length, limit) - Math.max(start, 0));
}

// Координаты листов относительно видимой области. В зазоре выбираем ближайший.
export function visiblePage(boxes: Box[], view: Size) {
  let index = 0,
    best = -Infinity;
  boxes.forEach((box, i) => {
    const area = overlap(box.x, box.width, view.width) * overlap(box.y, box.height, view.height);
    const score = area || -Math.max(0, box.y - view.height, -box.y - box.height);
    if (score > best) {
      best = score;
      index = i;
    }
  });
  return index;
}

// Минимальная поправка прокрутки, чтобы оставалась видна полоска бумаги.
function correction(start: number, length: number, limit: number) {
  const edge = Math.min(16, length, limit);
  return Math.max(start - limit + edge, Math.min(0, start + length - edge));
}
export function constrain(boxes: Box[], view: Size): Point {
  let delta = { x: 0, y: 0 },
    distance = Infinity;
  for (const box of boxes) {
    const x = correction(box.x, box.width, view.width);
    const y = correction(box.y, box.height, view.height);
    const d = x * x + y * y;
    if (d < distance) {
      distance = d;
      delta = { x, y };
    }
    if (!d) break;
  }
  return delta;
}

export function anchorDelta(before: Box, after: Box, point: Point) {
  return {
    x: after.x - point.x + ((point.x - before.x) * after.width) / before.width,
    y: after.y - point.y + ((point.y - before.y) * after.height) / before.height,
  };
}
