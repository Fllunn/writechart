import { arrowhead } from "../arrowhead.ts";
import type { Point, Shape } from "../drawing.ts";
import { dataSkew } from "./symbol-geometry.ts";

type Rectangle = Pick<Shape, "x" | "y" | "width" | "height">;

export const portDirection = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
} satisfies Record<string, Point>;

export function portPoint(shape: Shape, side: keyof typeof portDirection): Point {
  const { x, y, width, height } = shape;
  const skew = shape.kind === "data" ? dataSkew(width) : 0;
  switch (side) {
    case "left":
      return { x: x + skew / 2, y: y + height / 2 };
    case "right":
      return { x: x + width - skew / 2, y: y + height / 2 };
    case "top":
      return { x: x + width / 2, y };
    case "bottom":
      return { x: x + width / 2, y: y + height };
  }
}

export function rectanglePoints({ x, y, width, height }: Rectangle): Point[] {
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

export function polygonOf(shape: Shape): Point[] {
  if (shape.kind === "decision") {
    return (["top", "right", "bottom", "left"] as const).map((side) => portPoint(shape, side));
  }
  const corners = rectanglePoints(shape);
  if (shape.kind === "data") {
    const skew = dataSkew(shape.width);
    corners[0] = { ...corners[0], x: shape.x + skew };
    corners[2] = { ...corners[2], x: shape.x + shape.width - skew };
  }
  return corners;
}

export function boundsOf(points: readonly Point[]): Rectangle {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const difference = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;

/** Внешние точки обводки SVG с учётом заострения и отсечения углов. */
function outerStroke(points: readonly Point[], halfWidth: number, miterLimit: number): Point[] {
  const origin = points[0];
  const orientation = Math.sign(
    points.reduce(
      (area, point, index) =>
        area +
        cross(difference(point, origin), difference(points[(index + 1) % points.length], origin)),
      0,
    ),
  );
  const normals = points.map((point, index) => {
    const edge = difference(points[(index + 1) % points.length], point);
    const scale = orientation / Math.hypot(edge.x, edge.y);
    return { x: edge.y * scale, y: -edge.x * scale };
  });
  return points.flatMap((vertex, index) => {
    const a = normals[(index + normals.length - 1) % normals.length];
    const b = normals[index];
    const length = halfWidth / (1 + dot(a, b));
    const shift = { x: (a.x + b.x) * length, y: (a.y + b.y) * length };
    if (Math.hypot(shift.x, shift.y) <= Math.abs(halfWidth) * miterLimit) {
      return [{ x: vertex.x + shift.x, y: vertex.y + shift.y }];
    }
    return [a, b].map((normal) => ({
      x: vertex.x + normal.x * halfWidth,
      y: vertex.y + normal.y * halfWidth,
    }));
  });
}

/** Выпуклый внешний контур наконечника включает чёрную обводку. */
export function arrowOutline(from: Point, to: Point, strokeWidth: number): Point[] {
  const { tip, left, notch, right } = arrowhead(from, to, strokeWidth);
  const outline = outerStroke([tip, left, notch, right], strokeWidth / 2, 10);
  // Впадина посередине основания лежит внутри оболочки, нужной для проверки зазора.
  return outline.filter((_, index) => index !== 2);
}

const unitArrowBounds = boundsOf(arrowOutline({ x: 1, y: 0 }, { x: 0, y: 0 }, 1));
export const arrowReach = unitArrowBounds.x + unitArrowBounds.width;
export const arrowHalfWidth = unitArrowBounds.height / 2;

interface Outline {
  readonly points: readonly Point[];
  readonly bounds: Rectangle;
  readonly radius: number;
}

export interface RouteObstacle extends Outline {
  readonly shapeId?: string;
  readonly junctionId?: string;
  readonly axisAligned?: boolean;
}

export interface ObstacleGroup {
  readonly bounds: Rectangle;
  readonly obstacles: readonly RouteObstacle[];
}

/** Быстро исключаем из проверки целые полосы схемы, далёкие от отрезка. */
export function groupObstacles(obstacles: readonly RouteObstacle[]): ObstacleGroup[] {
  const sorted = obstacles.toSorted((a, b) => a.bounds.y - a.radius - (b.bounds.y - b.radius));
  const groups: ObstacleGroup[] = [];
  const groupSize = 16;
  for (let index = 0; index < sorted.length; index += groupSize) {
    const batch = sorted.slice(index, index + groupSize);
    const limits = batch.flatMap(({ bounds: { x, y, width, height }, radius }) => [
      { x: x - radius, y: y - radius },
      { x: x + width + radius, y: y + height + radius },
    ]);
    groups.push({ bounds: boundsOf(limits), obstacles: batch });
  }
  return groups;
}

function outline(points: readonly Point[], radius = 0): Outline {
  return { points, bounds: boundsOf(points), radius };
}

export function shapeObstacle(shape: Shape, strokeWidth: number): RouteObstacle {
  const { x, y, width, height } = shape;
  const boundary =
    shape.kind === "terminator"
      ? outline(
          [
            { x: x + height / 2, y: y + height / 2 },
            { x: x + width - height / 2, y: y + height / 2 },
          ],
          height / 2 + strokeWidth,
        )
      : outline(outerStroke(polygonOf(shape), strokeWidth, 4));
  return { ...boundary, shapeId: shape.id, axisAligned: shape.kind === "process" };
}

export function junctionObstacle(junctionId: string, rectangle: Rectangle): RouteObstacle {
  return { ...outline(rectanglePoints(rectangle)), junctionId, axisAligned: true };
}

const epsilon = 1e-8;

function nearBounds(a: Rectangle, b: Rectangle, gap: number): boolean {
  return (
    a.x + a.width + gap > b.x &&
    b.x + b.width + gap > a.x &&
    a.y + a.height + gap > b.y &&
    b.y + b.height + gap > a.y
  );
}

function separates(a: readonly Point[], b: readonly Point[]): boolean {
  return a.some((vertex, index) => {
    const edge = difference(a[(index + 1) % a.length], vertex);
    const normal = { x: -edge.y, y: edge.x };
    const aa = a.map((point) => dot(point, normal));
    const bb = b.map((point) => dot(point, normal));
    return Math.max(...aa) < Math.min(...bb) || Math.max(...bb) < Math.min(...aa);
  });
}

function verticesNearEdges(a: readonly Point[], b: readonly Point[], limit: number): boolean {
  return a.some((point) =>
    b.some((start, index) => {
      const edge = difference(b[(index + 1) % b.length], start);
      const offset = difference(point, start);
      const t = Math.max(0, Math.min(1, dot(offset, edge) / (dot(edge, edge) || 1)));
      return (offset.x - t * edge.x) ** 2 + (offset.y - t * edge.y) ** 2 < limit;
    }),
  );
}

function withinGap(a: Outline, b: Outline, gap: number): boolean {
  const distance = gap + a.radius + b.radius - epsilon;
  if (!nearBounds(a.bounds, b.bounds, distance)) return false;
  if (!separates(a.points, b.points) && !separates(b.points, a.points)) return true;
  return (
    verticesNearEdges(a.points, b.points, distance ** 2) ||
    verticesNearEdges(b.points, a.points, distance ** 2)
  );
}

/** Проверка центра линии для валидатора, в том числе у бокового порта параллелограмма. */
export function crossesShape(from: Point, to: Point, shape: Shape): boolean {
  const segment = outline([from, to]);
  if (shape.kind === "terminator") return withinGap(segment, shapeObstacle(shape, 0), 0);
  const polygon = polygonOf(shape);
  // Уменьшаем контур на допуск: касание и штатное примыкание допустимы.
  return withinGap(segment, outline(outerStroke(polygon, -0.001, Infinity)), 2 * epsilon);
}

export function strokeIsClear(
  from: Point,
  to: Point,
  groups: readonly ObstacleGroup[],
  strokeWidth: number,
  isUnrelated: (obstacle: RouteObstacle) => boolean,
  sourceId?: string,
  targetId?: string,
  preferredGap = 0,
): boolean {
  const half = strokeWidth / 2;
  const swept = {
    x: Math.min(from.x, to.x) - half,
    y: Math.min(from.y, to.y) - half,
    width: Math.abs(from.x - to.x) + strokeWidth,
    height: Math.abs(from.y - to.y) + strokeWidth,
  };
  const axis = from.y === to.y ? "x" : "y";
  const size = axis === "x" ? "width" : "height";
  const start = Math.min(from[axis], to[axis]);
  const end = Math.max(from[axis], to[axis]);
  const minimumGap = 2 * strokeWidth;
  let segment: Outline | undefined;
  return groups.every(
    (group) =>
      !nearBounds(swept, group.bounds, Math.max(minimumGap, preferredGap)) ||
      group.obstacles.every((obstacle) => {
        if (
          !isUnrelated(obstacle) ||
          (obstacle.shapeId !== undefined &&
            (obstacle.shapeId === sourceId || obstacle.shapeId === targetId))
        )
          return true;
        // Зазор вдоль контура нужен, когда проекции линии и фигуры перекрываются.
        const { bounds, radius } = obstacle;
        const alongside =
          preferredGap > minimumGap &&
          start < bounds[axis] + bounds[size] + radius - epsilon &&
          end > bounds[axis] - radius + epsilon;
        const gap = obstacle.shapeId === undefined ? 0 : alongside ? preferredGap : minimumGap;
        if (!nearBounds(swept, bounds, gap + radius - epsilon)) return true;
        if (obstacle.axisAligned) {
          if (gap === 0) return false;
          const dx = Math.max(
            0,
            swept.x - bounds.x - bounds.width,
            bounds.x - swept.x - swept.width,
          );
          const dy = Math.max(
            0,
            swept.y - bounds.y - bounds.height,
            bounds.y - swept.y - swept.height,
          );
          return dx ** 2 + dy ** 2 >= (gap - epsilon) ** 2;
        }
        segment ??= outline(rectanglePoints(swept));
        return !withinGap(segment, obstacle, gap);
      }),
  );
}

export function arrowFits(
  from: Point,
  to: Point,
  groups: readonly ObstacleGroup[],
  strokeWidth: number,
  isUnrelated: (obstacle: RouteObstacle) => boolean,
  targetId?: string,
): boolean {
  const direction = difference(to, from);
  const length = Math.hypot(direction.x, direction.y);
  const reach = arrowReach * strokeWidth;
  // Направление маршрута ортогонально. Большинство проверок достаточно сделать по габаритам.
  if ((reach - length) * length > epsilon) return false;
  const half = arrowHalfWidth * strokeWidth;
  const horizontal = direction.y === 0;
  const bounds = horizontal
    ? { x: to.x - (direction.x > 0 ? reach : 0), y: to.y - half, width: reach, height: 2 * half }
    : { x: to.x - half, y: to.y - (direction.y > 0 ? reach : 0), width: 2 * half, height: reach };
  let arrow: Outline | undefined;
  return groups.every(
    (group) =>
      !nearBounds(bounds, group.bounds, 2 * strokeWidth) ||
      group.obstacles.every((obstacle) => {
        if (!isUnrelated(obstacle) || (targetId !== undefined && obstacle.shapeId === targetId))
          return true;
        const gap = obstacle.shapeId === undefined ? 0 : 2 * strokeWidth;
        if (!nearBounds(bounds, obstacle.bounds, gap + obstacle.radius)) return true;
        arrow ??= outline(arrowOutline(from, to, strokeWidth));
        return !withinGap(arrow, obstacle, gap);
      }),
  );
}
