// Досрочные переходы: боковые линии от break, continue и return к их цели (design, «Переходы»).
import { axisLine, line, type Box, type Jump, type JumpSource } from "./box.ts";
import type { Spacing } from "./options.ts";

/** Полосы боковых линий break справа и, если нужно, слева от тела цикла. */
export interface BreakLanes {
  readonly left?: number;
  readonly right: number;
}

/** Забирает из коробки переходы к цели `targetLine` вида `kind`. */
export function takeJumps(box: Box, targetLine: number, kind: Jump["kind"]): Jump[] {
  const matches = (jump: Jump) => jump.targetLine === targetLine && jump.kind === kind;
  const jumps = box.jumps.filter(matches);
  box.jumps = box.jumps.filter((jump) => !matches(jump));
  return jumps;
}

/** Ближайшая свободная вертикаль слева: на `side` от фигур и на `step` от линий. */
export function leftLane({ side, step }: Spacing, box: Box): number {
  return Math.min(box.shapeMinX - side, box.minX - step);
}

export function rightLane({ side, step }: Spacing, box: Box): number {
  return Math.max(box.shapeMaxX + side, box.maxX + step);
}

/** Все переходы к одной цели входят в общую боковую линию `lane`. */
export function routeJumps(
  { gap }: Spacing,
  box: Box,
  starts: readonly JumpSource[],
  lane: number,
  target: { readonly x: number; readonly y: number },
  to?: string,
): void {
  const leads = starts
    .map(({ start, from, exit }) => ({
      start,
      from,
      exit,
      turn: { x: lane, y: exit ? start.y : start.y + gap / 2 },
    }))
    .sort((a, b) => Math.abs(b.turn.y - target.y) - Math.abs(a.turn.y - target.y));
  for (const [index, { start, from, exit, turn }] of leads.entries()) {
    const points = exit ? [start, turn] : [start, { x: start.x, y: turn.y }, turn];
    if (index === 0) {
      if (turn.y !== target.y) points.push({ x: lane, y: target.y });
      if (lane !== target.x) points.push(target);
    }
    box.lines.push(line(points, from, index === 0 ? to : undefined, exit));
  }
  if (leads.length > 0) {
    box.minX = Math.min(box.minX, lane);
    box.maxX = Math.max(box.maxX, lane);
  }
}

/** Отдельные полосы нужны, когда break выходит из ветки сбоку. */
export function breakLanes(
  spacing: Spacing,
  box: Box,
  breaks: readonly Jump[],
): BreakLanes | undefined {
  if (!breaks.some((jump) => jump.side)) return undefined;
  return {
    right: rightLane(spacing, box),
    left: breaks.some((jump) => jump.side === "left") ? leftLane(spacing, box) : undefined,
  };
}

/** Ведёт break цикла к продолжению под ним. */
export function connectBreaks(
  spacing: Spacing,
  box: Box,
  breaks: readonly Jump[],
  bodyBottom: number,
  lanes?: BreakLanes,
): void {
  if (breaks.length === 0) return;
  const { gap } = spacing;
  if (lanes) {
    const y = box.height - gap;
    const target = { x: 0, y };
    const right = breaks.filter((jump) => jump.side !== "left");
    routeJumps(spacing, box, right, lanes.right, target);
    if (lanes.left !== undefined) {
      const left = breaks.filter((jump) => jump.side === "left");
      routeJumps(spacing, box, left, lanes.left, target);
    }
    box.lines.push(axisLine(y, box.height));
    box.fallsThrough = true;
    return;
  }
  const [direct] = breaks;
  if (breaks.length === 1 && direct?.start.x === 0 && direct.start.y === bodyBottom) {
    box.lines.push(line([direct.start, { x: 0, y: box.height }], direct.from));
    box.fallsThrough = true;
    return;
  }
  const y = box.height + gap;
  if (box.fallsThrough) box.lines.push(axisLine(box.height, y, box.exit));
  routeJumps(spacing, box, breaks, rightLane(spacing, box), { x: 0, y });
  box.height = y;
  box.fallsThrough = true;
  box.exit = undefined;
}
