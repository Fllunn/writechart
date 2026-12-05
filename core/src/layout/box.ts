// Коробка конструкции: фигуры, линии и подписи в своих координатах, переходы без цели.
import type { Comment, FlowLine, Label, Point, Shape } from "../drawing.ts";
import type { TransferStep } from "../structure.ts";
import { exitLabel, type Branch, type Side } from "./branch.ts";

/** Линия без стрелок: стрелки ставит правило в конце раскладки. */
export type DraftLine = Omit<FlowLine, "arrows">;

/** Переход break, continue или return. Цель известна только конструкции, к которой он относится. */
export interface Jump {
  readonly kind: TransferStep["kind"];
  readonly targetLine: number;
  readonly start: Point;
  readonly from?: string;
  readonly exit?: Branch;
  readonly side?: Side;
}

export type JumpSource = Pick<Jump, "start" | "from" | "exit">;

/**
 * Коробка конструкции. Координаты относительно оси входа (x = 0) и верха (y = 0);
 * выход — на той же оси внизу (y = height).
 */
export interface Box {
  readonly shapes: Shape[];
  readonly lines: DraftLine[];
  readonly labels: Label[];
  readonly comments: Comment[];
  jumps: Jump[];
  /** Края всего содержимого. */
  minX: number;
  maxX: number;
  /** Края фигур: от них боковые линии отходят на `side`, от линий — на `step`. */
  shapeMinX: number;
  shapeMaxX: number;
  height: number;
  /** Комментарии выступают выше верха (y = 0) и ниже низа (y = height) коробки, мм. */
  overhangTop: number;
  overhangBottom: number;
  fallsThrough: boolean;
  /** Фигура, верх которой — вход коробки. */
  entry?: string;
  /** Фигура, низ которой — выход коробки. */
  exit?: string;
  /** Ветка прямого выхода, который достраивает последовательность. */
  exitBranch?: Branch;
}

export const emptyBox = (): Box => ({
  shapes: [],
  lines: [],
  labels: [],
  comments: [],
  jumps: [],
  minX: 0,
  maxX: 0,
  shapeMinX: 0,
  shapeMaxX: 0,
  height: 0,
  overhangTop: 0,
  overhangBottom: 0,
  fallsThrough: true,
});

export const boxAroundShape = (shape: Shape): Box => ({
  ...emptyBox(),
  shapes: [shape],
  minX: shape.x,
  maxX: -shape.x,
  shapeMinX: shape.x,
  shapeMaxX: -shape.x,
  height: shape.height,
  entry: shape.id,
  exit: shape.id,
});

/** Есть фигуры или путь обрывается переходом. */
export const hasContent = (box: Box) => box.height > 0 || !box.fallsThrough;

const shift = (point: Point, dx: number, dy: number): Point => ({
  x: point.x + dx,
  y: point.y + dy,
});

/** Копирует содержимое `child` в `target` со сдвигом. */
export function place(target: Box, child: Box, dx: number, dy: number): void {
  for (const s of child.shapes) target.shapes.push({ ...s, x: s.x + dx, y: s.y + dy });
  for (const line of child.lines) {
    target.lines.push({ ...line, points: line.points.map((p) => shift(p, dx, dy)) });
  }
  for (const label of child.labels)
    target.labels.push({ ...label, x: label.x + dx, y: label.y + dy });
  for (const comment of child.comments) {
    target.comments.push({
      ...comment,
      x: comment.x + dx,
      y: comment.y + dy,
      leader: comment.leader.map((p) => shift(p, dx, dy)),
    });
  }
  for (const jump of child.jumps) target.jumps.push({ ...jump, start: shift(jump.start, dx, dy) });
  target.minX = Math.min(target.minX, child.minX + dx);
  target.maxX = Math.max(target.maxX, child.maxX + dx);
  if (child.shapes.length > 0) {
    target.shapeMinX = Math.min(target.shapeMinX, child.shapeMinX + dx);
    target.shapeMaxX = Math.max(target.shapeMaxX, child.shapeMaxX + dx);
  }
}

export const line = (points: Point[], from?: string, to?: string, exit?: Branch): DraftLine => ({
  points,
  ...(from === undefined ? {} : { from }),
  ...(to === undefined ? {} : { to }),
  ...(exit === undefined ? {} : { exit: exitLabel(exit) }),
});

/** Вертикальный отрезок оси x = 0. */
export const axisLine = (top: number, bottom: number, from?: string, to?: string, exit?: Branch) =>
  line(
    [
      { x: 0, y: top },
      { x: 0, y: bottom },
    ],
    from,
    to,
    exit,
  );
