// Оценка варианта раскладки: пересечения линий и линии через фигуры.
import { segmentThroughShape, type Point } from "../drawing.ts";
import type { Box, DraftLine } from "./box.ts";

type Span = { readonly axis: number; readonly start: number; readonly end: number };

const epsilon = 1e-6;
const axisKey = (n: number) => Math.round(n / epsilon);
const inside = (value: number, start: number, end: number) =>
  value > start + epsilon && value < end - epsilon;

/** Наложения отрезков на одной прямой. */
function overlapping(spans: Span[]): number {
  spans.sort((a, b) => axisKey(a.axis) - axisKey(b.axis) || a.start - b.start);
  let count = 0;
  for (const [i, a] of spans.entries()) {
    for (let j = i + 1; j < spans.length; j++) {
      const b = spans[j];
      if (!b || axisKey(b.axis) !== axisKey(a.axis) || b.start >= a.end - epsilon) break;
      if (b.end > b.start + epsilon) count++;
    }
  }
  return count;
}

/** Пересечения и наложения линий. Стыки концов отрезков и Т-образные соединения допустимы. */
export function intersectionCount(lines: readonly DraftLine[]): number {
  const horizontal: Span[] = [];
  const vertical: Span[] = [];
  for (const { points } of lines) {
    for (const [i, a] of points.entries()) {
      const b = points[i + 1];
      if (!b) break;
      if (a.x === b.x) {
        vertical.push({ axis: a.x, start: Math.min(a.y, b.y), end: Math.max(a.y, b.y) });
      } else {
        horizontal.push({ axis: a.y, start: Math.min(a.x, b.x), end: Math.max(a.x, b.x) });
      }
    }
  }

  let count = overlapping(horizontal) + overlapping(vertical);
  for (const h of horizontal) {
    // Берём только вертикальные отрезки внутри горизонтального диапазона.
    let first = 0;
    let last = vertical.length;
    while (first < last) {
      const middle = Math.floor((first + last) / 2);
      if (axisKey(vertical[middle]?.axis ?? Infinity) <= axisKey(h.start + epsilon))
        first = middle + 1;
      else last = middle;
    }
    for (let i = first; i < vertical.length; i++) {
      const v = vertical[i];
      if (!v || axisKey(v.axis) >= axisKey(h.end - epsilon)) break;
      if (inside(v.axis, h.start, h.end) && inside(h.axis, v.start, v.end)) count++;
    }
  }
  return count;
}

/** Какая-то линия коробки проходит через фигуру. */
export function hitsShape(box: Box): boolean {
  return box.lines.some(({ points }) =>
    points.some((point, i) => {
      const next = points[i + 1];
      if (!next) return false;
      const segment: [Point, Point] = [point, next];
      return box.shapes.some((shape) => segmentThroughShape(segment, shape));
    }),
  );
}

/** Изломы всех линий: меньше — короче маршруты. */
export const turnCount = (box: Box) =>
  box.lines.reduce((sum, line) => sum + Math.max(0, line.points.length - 2), 0);
