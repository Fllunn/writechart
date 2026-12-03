import type { Point } from "./drawing.ts";

/** Та же геометрия используется при проверке маршрута и построении SVG. */
export function arrowhead(from: Point, to: Point, strokeWidth: number) {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
  const tipOffset = 1.118 * strokeWidth;
  const arrowLength = 7 * strokeWidth;
  const halfWidth = arrowLength / 2;
  const tip = { x: to.x - ux * tipOffset, y: to.y - uy * tipOffset };
  const base = { x: tip.x - ux * arrowLength, y: tip.y - uy * arrowLength };
  const notch = { x: tip.x - ux * arrowLength * 0.75, y: tip.y - uy * arrowLength * 0.75 };
  return {
    tip,
    left: { x: base.x - uy * halfWidth, y: base.y + ux * halfWidth },
    notch,
    right: { x: base.x + uy * halfWidth, y: base.y - ux * halfWidth },
  };
}
