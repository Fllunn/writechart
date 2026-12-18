// Контур символа ГОСТ в SVG: фигура по виду блока, пунктир у неактивных.
import type { Point, Shape } from "../drawing.ts";
import { dataSkew, predefinedInset, preparationSkew } from "../layout/symbol-geometry.ts";
import { el, formatNumber as n, type SvgAttributes, type SvgNode } from "./svg-builder.ts";

const dash = "2 1";

export const pointKey = (point: Point) => `${n(point.x)},${n(point.y)}`;
export const points = (list: readonly Point[]) => list.map(pointKey).join(" ");

export function outline(shape: Shape): SvgNode[] {
  const { x, y, width: w, height: h } = shape;
  const dashed: SvgAttributes = shape.dashed ? { "stroke-dasharray": dash } : {};
  switch (shape.kind) {
    case "process":
      return [el("rect", { x, y, width: w, height: h, ...dashed })];
    case "predefined": {
      const inset = predefinedInset(h);
      return [
        el("rect", { x, y, width: w, height: h }),
        ...[x + inset, x + w - inset].map((side) =>
          el("path", { d: `M ${n(side)} ${n(y)} V ${n(y + h)}` }),
        ),
      ];
    }
    case "preparation": {
      const s = preparationSkew(h);
      return [
        el("polygon", {
          points: points([
            { x: x + s, y },
            { x: x + w - s, y },
            { x: x + w, y: y + h / 2 },
            { x: x + w - s, y: y + h },
            { x: x + s, y: y + h },
            { x, y: y + h / 2 },
          ]),
        }),
      ];
    }
    case "data": {
      const s = dataSkew(w);
      return [
        el("polygon", {
          points: points([
            { x: x + s, y },
            { x: x + w, y },
            { x: x + w - s, y: y + h },
            { x, y: y + h },
          ]),
          ...dashed,
        }),
      ];
    }
    case "decision":
      return [
        el("polygon", {
          points: points([
            { x: x + w / 2, y },
            { x: x + w, y: y + h / 2 },
            { x: x + w / 2, y: y + h },
            { x, y: y + h / 2 },
          ]),
          ...dashed,
        }),
      ];
    case "terminator": {
      // Две горизонтальные прямые и две полуокружности.
      const r = h / 2;
      const d = [
        `M ${n(x + r)} ${n(y)}`,
        `H ${n(x + w - r)}`,
        `A ${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}`,
        `H ${n(x + r)}`,
        `A ${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}`,
        "Z",
      ].join(" ");
      return [el("path", { d, ...dashed })];
    }
  }
}
