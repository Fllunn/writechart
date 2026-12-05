// Колонка — полоса части между двумя разрезами: фигуры целиком, линии обрезаны, соединители на разрезах
// (design, решения 3 и 7).
import {
  arrowsOf,
  type ArrowRule,
  type Comment,
  type Connector,
  type Drawing,
  type FlowLine,
  type Label,
  type Point,
  type Shape,
} from "../drawing.ts";
import { labelRect, type ConnectorSizes, type CutLevel } from "./levels.ts";

const epsilon = 0.001;

/** Граница колонки: край части (без соединителей) или разрез с метками его пар. */
export interface Boundary {
  readonly y: number;
  readonly level?: CutLevel;
  /** Метка каждой пары разреза, по порядку `level.crossings`. */
  readonly labels?: readonly string[];
}

export interface Column {
  readonly shapes: readonly Shape[];
  readonly lines: readonly FlowLine[];
  readonly labels: readonly Label[];
  readonly comments: readonly Comment[];
  readonly connectors: readonly Connector[];
  /** Края содержимого с соединителями, в координатах части. */
  readonly minX: number;
  readonly maxX: number;
  readonly top: number;
  readonly bottom: number;
}

interface Piece {
  points: Point[];
  startsAtOrigin: boolean;
  endsAtOrigin: boolean;
}

/** Части ортогональной линии внутри полосы `top ≤ y ≤ bottom`. */
function clip(points: readonly Point[], top: number, bottom: number): Piece[] {
  const pieces: Piece[] = [];
  let current: Piece | undefined;
  const last = points.length - 1;
  points.forEach((q, i) => {
    const p = points[i - 1];
    if (!p) return;
    const low = Math.min(p.y, q.y);
    const high = Math.max(p.y, q.y);
    if (high < top - epsilon || low > bottom + epsilon) {
      current = undefined;
      return;
    }
    const cut = (point: Point): Point => ({
      x: point.x,
      y: Math.min(bottom, Math.max(top, point.y)),
    });
    const [from, to] = [cut(p), cut(q)];
    if (Math.abs(from.y - to.y) < epsilon && Math.abs(from.x - to.x) < epsilon) {
      current = undefined;
      return;
    }
    if (!current) {
      current = {
        points: [from],
        startsAtOrigin: i === 1 && from.y === p.y,
        endsAtOrigin: false,
      };
      pieces.push(current);
    }
    current.points.push(to);
    if (to.y !== q.y) current = undefined;
    else if (i === last) current.endsAtOrigin = true;
  });
  return pieces;
}

/** Точка линии на разрезе: сдвинуть до края своей окружности. */
function toCircle(
  point: Point,
  boundary: Boundary,
  sizes: ConnectorSizes,
  direction: 1 | -1,
): Point {
  const crossing = boundary.level?.crossings.find((c) => Math.abs(c.x - point.x) < epsilon);
  if (!crossing || !boundary.level || Math.abs(point.y - boundary.y) >= epsilon) return point;
  return {
    x: point.x,
    y: circleEdge(boundary.level, boundary.y, crossing.stair, sizes, direction),
  };
}

/** Край окружности, обращённый к колонке: отступ от разреза и ступень лесенки. */
function circleEdge(
  level: CutLevel,
  y: number,
  stair: number,
  sizes: ConnectorSizes,
  direction: 1 | -1,
): number {
  const pad = direction === 1 ? level.outPad : level.inPad;
  return y + direction * (pad + stair * (sizes.diameter + sizes.gap));
}

function connectorsOf(boundary: Boundary, sizes: ConnectorSizes, direction: 1 | -1): Connector[] {
  const { level, labels } = boundary;
  if (!level) return [];
  const r = sizes.diameter / 2;
  return level.crossings.map((crossing, i) => {
    const edge = circleEdge(level, boundary.y, crossing.stair, sizes, direction);
    // Низ колонки: линия вниз уходит в соединитель; верх: линия вниз выходит из него.
    const entering = direction === 1 ? crossing.down : !crossing.down;
    return {
      x: crossing.x,
      y: edge + direction * r,
      diameter: sizes.diameter,
      label: labels?.[i] ?? "",
      role: entering ? "out" : "in",
    };
  });
}

/** Элемент части для быстрого подсчёта ширины колонок: края по высоте и по ширине. */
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

/**
 * Ширины колонок между границами `ys` (сверху вниз) одним проходом — те же, что у `buildColumn`,
 * без сборки колонок: так подбор масштаба не строит колонки на каждой пробе.
 */
export function columnWidths(
  extents: readonly Extent[],
  boundaries: readonly Boundary[],
  sizes: ConnectorSizes,
): number[] {
  const count = boundaries.length - 1;
  const minX = Array.from({ length: count }, () => Infinity);
  const maxX = Array.from({ length: count }, () => -Infinity);
  const y = (i: number) => boundaries[i]?.y ?? 0;
  let first = 0;
  for (const item of extents) {
    // Первая колонка, низ которой не выше верха элемента; верхи идут по возрастанию.
    while (first < count - 1 && y(first + 1) < item.top - epsilon) first += 1;
    for (let c = first; c < count && y(c) < item.bottom + epsilon; c++) {
      if (item.bottom < y(c) - epsilon || item.top > y(c + 1) + epsilon) continue;
      minX[c] = Math.min(minX[c] ?? Infinity, item.minX);
      maxX[c] = Math.max(maxX[c] ?? -Infinity, item.maxX);
    }
  }
  const r = sizes.diameter / 2;
  boundaries.forEach((boundary, i) => {
    for (const crossing of boundary.level?.crossings ?? []) {
      for (const c of [i - 1, i]) {
        if (c < 0 || c >= count) continue;
        minX[c] = Math.min(minX[c] ?? Infinity, crossing.x - r);
        maxX[c] = Math.max(maxX[c] ?? -Infinity, crossing.x + r);
      }
    }
  });
  return minX.map((left, c) => (maxX[c] ?? 0) - left);
}

/**
 * Все колонки части между соседними границами `boundaries` (сверху вниз). Элементы части
 * раскладываются по колонкам одним проходом, и каждая колонка собирается только из своих:
 * без этого каждая колонка перебирала бы все элементы части.
 */
export function buildColumns(
  part: Drawing,
  boundaries: readonly Boundary[],
  sizes: ConnectorSizes,
  arrowRule: ArrowRule,
): Column[] {
  const count = boundaries.length - 1;
  const y = (i: number) => boundaries[i]?.y ?? 0;
  /** Первая колонка, низ которой не выше `value`. */
  const first = (value: number) => {
    let low = 0;
    let high = count - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (y(middle + 1) < value - epsilon) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const buckets = Array.from({ length: count }, () => ({
    shapes: [] as Shape[],
    comments: [] as Comment[],
    labels: [] as Label[],
    lines: [] as FlowLine[],
  }));
  for (const shape of part.shapes) buckets[first(shape.y)]?.shapes.push(shape);
  for (const comment of part.comments) buckets[first(comment.y)]?.comments.push(comment);
  for (const label of part.labels) buckets[first(labelRect(part, label).y)]?.labels.push(label);
  for (const line of part.lines) {
    const ys = line.points.map((p) => p.y);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    for (let c = first(top); c < count && y(c) <= bottom + epsilon; c++) {
      buckets[c]?.lines.push(line);
    }
  }
  return buckets.map((bucket, c) =>
    buildColumn(
      { ...part, ...bucket },
      boundaries[c] ?? { y: 0 },
      boundaries[c + 1] ?? { y: 0 },
      sizes,
      arrowRule,
    ),
  );
}

/** Колонка части между границами `top` и `bottom`. */
export function buildColumn(
  part: Drawing,
  top: Boundary,
  bottom: Boundary,
  sizes: ConnectorSizes,
  arrowRule: ArrowRule,
): Column {
  const inside = (y1: number, y2: number) => y1 >= top.y - epsilon && y2 <= bottom.y + epsilon;
  const shapes = part.shapes.filter((s) => inside(s.y, s.y + s.height));
  const comments = part.comments.filter((c) => inside(c.y, c.y + c.height));
  const labels = part.labels.filter((label) => {
    const rect = labelRect(part, label);
    return inside(rect.y, rect.y + rect.height);
  });
  const lines: FlowLine[] = [];
  for (const line of part.lines) {
    for (const piece of clip(line.points, top.y, bottom.y)) {
      const points = piece.points.map((point) =>
        Math.abs(point.y - top.y) < epsilon
          ? toCircle(point, top, sizes, -1)
          : toCircle(point, bottom, sizes, 1),
      );
      lines.push({
        points,
        arrows: arrowsOf(points, arrowRule),
        ...(piece.startsAtOrigin && line.from !== undefined ? { from: line.from } : {}),
        ...(piece.endsAtOrigin && line.to !== undefined ? { to: line.to } : {}),
        ...(piece.startsAtOrigin && line.exit !== undefined ? { exit: line.exit } : {}),
      });
    }
  }
  const connectors = [...connectorsOf(top, sizes, -1), ...connectorsOf(bottom, sizes, 1)];

  const xs: number[] = [];
  for (const s of shapes) xs.push(s.x, s.x + s.width);
  for (const c of comments) xs.push(c.x, c.x + c.width, ...c.leader.map((p) => p.x));
  for (const label of labels) {
    const rect = labelRect(part, label);
    xs.push(rect.x, rect.x + rect.width);
  }
  for (const line of lines) for (const p of line.points) xs.push(p.x);
  for (const c of connectors) xs.push(c.x - c.diameter / 2, c.x + c.diameter / 2);

  return {
    shapes,
    lines,
    labels,
    comments,
    connectors,
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    top: top.y - (top.level ? top.level.connectorSpace + top.level.inPad : 0),
    bottom: bottom.y + (bottom.level ? bottom.level.connectorSpace + bottom.level.outPad : 0),
  };
}
