// Места разреза части: свободные уровни по горизонтали и линии, которые их пересекают (design, решение 1).
import { labelRect, type Drawing, type Point } from "../drawing.ts";

const epsilon = 0.001;

/** Вертикальный отрезок линии, который пересекает уровень. */
export interface Crossing {
  readonly x: number;
  /** Линия на этом отрезке идёт вниз. */
  readonly down: boolean;
  /** Ступень лесенки соединителей: 0 — у самого разреза. */
  readonly stair: number;
}

export interface CutLevel {
  readonly y: number;
  /** Слева направо. */
  readonly crossings: readonly Crossing[];
  /** Место под соединители у разреза по высоте: окружность и ступени лесенки, мм. */
  readonly connectorSpace: number;
  /**
   * Отступ от разреза до верха выходного соединителя (колонка кончается здесь) и от низа входного
   * до разреза (колонка начинается здесь): соединитель стоит от соседнего блока или слияния линий
   * не ближе межблочного промежутка, как блок.
   */
  readonly outPad: number;
  readonly inPad: number;
  /**
   * Лишние пары соединителей: все линии, кроме главной оси части. Ноль — разрез между шагами
   * основной линии; линия сбоку (выход «нет», возврат) — разрез внутри конструкции.
   */
  readonly extra: number;
}

/** Части схемы, через которые не проходит разрез, по высоте. */
interface Span {
  readonly top: number;
  readonly bottom: number;
}

/** Размеры соединителей разреза. */
export interface ConnectorSizes {
  readonly diameter: number;
  /** Соседние соединители ближе `diameter + step` по горизонтали идут лесенкой. */
  readonly step: number;
  /** Промежуток между ступенями лесенки. */
  readonly gap: number;
}

/** Ступени лесенки: соседний соединитель ближе диаметра и шага — на ступень ниже предыдущего. */
export function withStairs(
  crossings: readonly Omit<Crossing, "stair">[],
  sizes: ConnectorSizes,
): Crossing[] {
  const sorted = [...crossings].sort((a, b) => a.x - b.x);
  const result: Crossing[] = [];
  for (const crossing of sorted) {
    const previous = result.at(-1);
    const close = previous !== undefined && crossing.x - previous.x < sizes.diameter + sizes.step;
    result.push({ ...crossing, stair: close ? previous.stair + 1 : 0 });
  }
  return result;
}

export const connectorSpace = (crossings: readonly Crossing[], sizes: ConnectorSizes): number =>
  crossings.length === 0
    ? 0
    : sizes.diameter + Math.max(...crossings.map((c) => c.stair)) * (sizes.diameter + sizes.gap);

/** Элемент части: края по высоте и по ширине. */
export interface Extent {
  readonly top: number;
  readonly bottom: number;
  readonly minX: number;
  readonly maxX: number;
}

/** Края фигур, комментариев, подписей и отрезков линий части, по возрастанию верха. */
export function extentsOf(part: Drawing): Extent[] {
  const result: Extent[] = [];
  for (const s of part.shapes)
    result.push({ top: s.y, bottom: s.y + s.height, minX: s.x, maxX: s.x + s.width });
  for (const c of part.comments) {
    const xs = [c.x, c.x + c.width, ...c.leader.map((p) => p.x)];
    result.push({ top: c.y, bottom: c.y + c.height, minX: Math.min(...xs), maxX: Math.max(...xs) });
  }
  for (const label of part.labels) {
    const r = labelRect(part, label);
    result.push({ top: r.y, bottom: r.y + r.height, minX: r.x, maxX: r.x + r.width });
  }
  for (const line of part.lines) {
    line.points.forEach((q, i) => {
      const p = line.points[i - 1];
      if (!p) return;
      result.push({
        top: Math.min(p.y, q.y),
        bottom: Math.max(p.y, q.y),
        minX: Math.min(p.x, q.x),
        maxX: Math.max(p.x, q.x),
      });
    });
  }
  return result.sort((a, b) => a.top - b.top);
}

/** Края содержимого части по высоте. */
export function contentSpan(drawing: Drawing): Span {
  const extents = extentsOf(drawing);
  return {
    top: Math.min(...extents.map((e) => e.top)),
    bottom: Math.max(...extents.map((e) => e.bottom)),
  };
}

/** Где резать нельзя: фигуры, комментарии, подписи, горизонтальные отрезки и выходы «да». */
function blockedSpans(drawing: Drawing): Span[] {
  const spans: Span[] = [];
  for (const shape of drawing.shapes) spans.push({ top: shape.y, bottom: shape.y + shape.height });
  for (const comment of drawing.comments) {
    const leader = comment.leader.map((p) => p.y);
    spans.push({
      top: Math.min(comment.y, ...leader),
      bottom: Math.max(comment.y + comment.height, ...leader),
    });
  }
  for (const label of drawing.labels) {
    const rect = labelRect(drawing, label);
    spans.push({ top: rect.y, bottom: rect.y + rect.height });
  }
  const decisions = new Set(
    drawing.shapes
      .filter((shape) => shape.kind === "decision" || shape.kind === "preparation")
      .map((shape) => shape.id),
  );
  for (const line of drawing.lines) {
    const ys = line.points.map((p) => p.y);
    // Ветка «да» не отрывается от ромба или шестиугольника: вся линия выхода — без разреза.
    if (line.exit === "да" && line.from !== undefined && decisions.has(line.from)) {
      spans.push({ top: Math.min(...ys), bottom: Math.max(...ys) });
    }
    line.points.forEach((q, i) => {
      const p = line.points[i - 1];
      if (p && Math.abs(p.y - q.y) < epsilon) spans.push({ top: q.y, bottom: q.y });
    });
  }
  return spans.sort((a, b) => a.top - b.top || a.bottom - b.bottom);
}

interface Vertical {
  readonly betweenSteps: boolean;
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
  readonly down: boolean;
}

function verticals(drawing: Drawing): Vertical[] {
  const result: Vertical[] = [];
  for (const line of drawing.lines) {
    line.points.forEach((q: Point, i) => {
      const p = line.points[i - 1];
      if (!p || Math.abs(p.x - q.x) >= epsilon || Math.abs(p.y - q.y) < epsilon) return;
      result.push({
        betweenSteps: line.betweenSteps === true,
        x: p.x,
        top: Math.min(p.y, q.y),
        bottom: Math.max(p.y, q.y),
        down: q.y > p.y,
      });
    });
  }
  return result.sort((a, b) => a.top - b.top);
}

/**
 * Уровни, где часть можно разрезать, сверху вниз: середины свободных промежутков не короче
 * `minFree`, у которых выше и ниже по меньшей мере две фигуры.
 */
export function cutLevels(
  drawing: Drawing,
  minFree: number,
  sizes: ConnectorSizes,
  betweenStepsOnly = false,
): CutLevel[] {
  const span = contentSpan(drawing);
  const candidates: Span[] = [];
  let cursor = span.top;
  for (const blocked of blockedSpans(drawing)) {
    if (blocked.top - cursor >= minFree) candidates.push({ top: cursor, bottom: blocked.top });
    cursor = Math.max(cursor, blocked.bottom);
  }
  if (span.bottom - cursor >= minFree) candidates.push({ top: cursor, bottom: span.bottom });

  const tops = drawing.shapes.map((s) => s.y).sort((a, b) => a - b);
  const allowed = candidates
    .map((free) => ({ ...free, y: (free.top + free.bottom) / 2 }))
    .filter(({ y }) => {
      const above = shapesAbove(tops, y);
      return above >= 2 && tops.length - above >= 2;
    });

  const start = drawing.shapes.find((shape) => shape.role === "start");
  const axisX = start ? start.x + start.width / 2 : 0;
  const segments = verticals(drawing);
  let next = 0;
  let active: Vertical[] = [];
  return allowed.flatMap(({ y, top, bottom }) => {
    while (next < segments.length && (segments[next]?.top ?? Infinity) < y) {
      const segment = segments[next];
      if (segment) active.push(segment);
      next += 1;
    }
    active = active.filter((segment) => segment.bottom > y);
    if (betweenStepsOnly && (active.length !== 1 || !active[0]?.betweenSteps || !active[0].down))
      return [];
    const crossings = withStairs(
      active
        .filter((segment) => segment.top < y - epsilon && segment.bottom > y + epsilon)
        .map(({ x, down }) => ({ x, down })),
      sizes,
    );
    const onAxis = crossings.some((c) => Math.abs(c.x - axisX) < epsilon) ? 1 : 0;
    return {
      y,
      crossings,
      connectorSpace: connectorSpace(crossings, sizes),
      outPad: crossings.length === 0 ? 0 : Math.max(0, sizes.gap - (y - top)),
      inPad: crossings.length === 0 ? 0 : Math.max(0, sizes.gap - (bottom - y)),
      extra: crossings.length - onAxis,
    };
  });
}

/** Число фигур с верхом выше `y`: по нему считается, сколько фигур в колонке. */
export function shapesAbove(sortedTops: readonly number[], y: number): number {
  let low = 0;
  let high = sortedTops.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((sortedTops[middle] ?? Infinity) < y) low = middle + 1;
    else high = middle;
  }
  return low;
}
