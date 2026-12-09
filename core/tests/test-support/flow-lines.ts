// Поиск фигур и линий на чертеже для тестов раскладки.
import type { Drawing, FlowLine, Point, Shape } from "../../src/drawing.ts";

export const shapeText = (shape: Shape) =>
  shape.lines.map((line) => line.map((part) => part.text).join("")).join(" ");

export function shape(drawing: Drawing, text: string): Shape {
  const found = drawing.shapes.find((s) => shapeText(s) === text);
  if (!found) throw new Error(`Нет фигуры «${text}»: ${drawing.shapes.map(shapeText).join(" | ")}`);
  return found;
}

export const exitsOf = (drawing: Drawing, s: Shape) =>
  drawing.lines.filter((line) => line.from === s.id);

export const last = (line: FlowLine): Point => line.points.at(-1) ?? { x: NaN, y: NaN };

export function exit(drawing: Drawing, s: Shape, label: "да" | "нет"): FlowLine {
  const found = exitsOf(drawing, s).find((line) => line.exit === label);
  if (!found) throw new Error(`У «${shapeText(s)}» нет выхода «${label}»`);
  return found;
}

export const segments = (line: FlowLine) =>
  line.points.slice(1).map((point, i): [Point, Point] => [line.points[i] ?? point, point]);

export const samePoint = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;

/** Ищет первые фигуры по направлению линий, включая стыки в середине отрезка. */
export function nextShapes(drawing: Drawing, first: FlowLine): string[] {
  const targets = new Set<string>();
  const visited = new Set<FlowLine>();
  const pending = [first];
  for (let line = pending.pop(); line; line = pending.pop()) {
    if (visited.has(line)) continue;
    visited.add(line);
    if (line.to) {
      targets.add(line.to);
      continue;
    }
    const end = last(line);
    for (const candidate of drawing.lines) {
      if (visited.has(candidate) || samePoint(end, last(candidate))) continue;
      const joins = segments(candidate).some(([a, b]) => {
        if (samePoint(end, a)) return true;
        if (a.x === b.x && Math.abs(end.x - a.x) < 1e-6) {
          return end.y > Math.min(a.y, b.y) && end.y < Math.max(a.y, b.y);
        }
        if (a.y === b.y && Math.abs(end.y - a.y) < 1e-6) {
          return end.x > Math.min(a.x, b.x) && end.x < Math.max(a.x, b.x);
        }
        return false;
      });
      if (joins) pending.push(candidate);
    }
  }
  return [...targets];
}
