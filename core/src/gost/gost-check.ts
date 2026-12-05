// Проверка чертежа по правилам ГОСТ 19.701-90 и вида схемы (design, решения 14, 19–21). Позже — функция продукта.
import {
  arrowOnLeftOrUp,
  arrowsOf,
  type ArrowRule,
  type Comment,
  type Drawing,
  type FlowLine,
  type Point,
  segmentThroughShape,
  type Shape,
} from "../drawing.ts";
import { commentPaddingX } from "../layout/comments.ts";
import { textWidth } from "../layout/fonts/font-metrics.ts";
import {
  dataSkew,
  decisionWidth,
  minBlockWidth,
  preparationSkew,
  processWidthOnDataAxis,
  type SymbolKind,
} from "../layout/symbol-geometry.ts";
import { lineWidth, textFits } from "../layout/symbols.ts";

export type GostRule =
  | "allowed-symbol"
  | "symbol-size"
  | "column-width"
  | "block-height"
  | "decision-exits"
  | "loop-ports"
  | "has-entry"
  | "has-exit"
  | "orthogonal-lines"
  | "arrows"
  | "shapes-overlap"
  | "line-through-shape"
  | "text-fits"
  | "comment-attached"
  | "comment-overlap"
  | "connector-size"
  | "line-through-connector";

export interface GostViolation {
  readonly rule: GostRule;
  /** Фигура (`id`) или линия (`line N`, с 1). */
  readonly target: string;
  readonly message: string;
}

/**
 * Символы, которые ГОСТ 19.701-90 (раздел 5) разрешает в схеме программы и которые есть в этой версии.
 * «Комментарий» и «Соединитель» тоже разрешены; они хранятся отдельно от фигур (`drawing.comments`,
 * `drawing.connectors`) и проверяются своими правилами.
 */
const allowedSymbols: ReadonlySet<string> = new Set<SymbolKind>([
  "terminator",
  "process",
  "data",
  "decision",
  "preparation",
  "predefined",
]);

const epsilon = 0.001;
const near = (a: number, b: number) => Math.abs(a - b) < epsilon;

const lineName = (index: number) => `line ${index + 1}`;
const centerX = (shape: Shape) => shape.x + shape.width / 2;

/** Оси старых чертежей можно восстановить по вертикальным соединениям между блоками. */
function connectedAxes(lines: readonly FlowLine[]): Map<string, number> {
  const axes = new Map<string, number>();
  for (const line of lines) {
    const [start, end] = line.points;
    if (line.points.length !== 2 || !start || !end || !near(start.x, end.x)) continue;
    if (line.from !== undefined) axes.set(line.from, start.x);
    if (line.to !== undefined) axes.set(line.to, start.x);
  }
  return axes;
}

function segments(line: FlowLine): [Point, Point][] {
  return line.points.slice(1).map((point, i): [Point, Point] => [line.points[i] ?? point, point]);
}

function overlap(a: Shape, b: Shape): boolean {
  return (
    a.x + epsilon < b.x + b.width &&
    b.x + epsilon < a.x + a.width &&
    a.y + epsilon < b.y + b.height &&
    b.y + epsilon < a.y + a.height
  );
}

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const rectsOverlap = (a: Rect, b: Rect) =>
  a.x + epsilon < b.x + b.width &&
  b.x + epsilon < a.x + a.width &&
  a.y + epsilon < b.y + b.height &&
  b.y + epsilon < a.y + a.height;

/** Отрезок заходит внутрь прямоугольника (касание края не считается). */
const segmentThroughRect = ([p, q]: readonly [Point, Point], r: Rect) =>
  segmentThroughShape([p, q], { ...r, id: "", kind: "process", lines: [], dashed: false });

function onSegment(p: Point, a: Point, b: Point): boolean {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < epsilon) return Math.hypot(p.x - a.x, p.y - a.y) < epsilon;
  const cross = Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length;
  const dot = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (length * length);
  return cross < 0.01 && dot > -epsilon && dot < 1 + epsilon;
}

/** Точка лежит на контуре фигуры. */
function onOutline(shape: Shape, p: Point): boolean {
  const { x, y, width: w, height: h } = shape;
  const polygon = (corners: Point[]) =>
    corners.some((a, i) => onSegment(p, a, corners[(i + 1) % corners.length] ?? a));
  switch (shape.kind) {
    case "process":
    case "predefined":
      return polygon([
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ]);
    case "data": {
      const s = dataSkew(w);
      return polygon([
        { x: x + s, y },
        { x: x + w, y },
        { x: x + w - s, y: y + h },
        { x, y: y + h },
      ]);
    }
    case "decision":
      return polygon([
        { x: x + w / 2, y },
        { x: x + w, y: y + h / 2 },
        { x: x + w / 2, y: y + h },
        { x, y: y + h / 2 },
      ]);
    case "preparation": {
      const s = preparationSkew(h);
      return polygon([
        { x: x + s, y },
        { x: x + w - s, y },
        { x: x + w, y: y + h / 2 },
        { x: x + w - s, y: y + h },
        { x: x + s, y: y + h },
        { x, y: y + h / 2 },
      ]);
    }
    case "terminator": {
      const r = h / 2;
      const arc = (cx: number) => Math.abs(Math.hypot(p.x - cx, p.y - (y + r)) - r) < 0.01;
      return (
        (p.x <= x + r + epsilon && arc(x + r)) ||
        (p.x >= x + w - r - epsilon && arc(x + w - r)) ||
        onSegment(p, { x: x + r, y }, { x: x + w - r, y }) ||
        onSegment(p, { x: x + r, y: y + h }, { x: x + w - r, y: y + h })
      );
    }
  }
}

/** Правила комментариев: пунктир от контура своей фигуры к середине скобки, без наложений. */
function checkComments(
  drawing: Drawing,
  add: (rule: GostRule, target: string, message: string) => void,
) {
  const { style, rules, labelScale } = drawing;
  const labelSize = style.size * labelScale;
  const labelRects: Rect[] = drawing.labels.map((label) => ({
    x: label.x,
    y: label.y - 0.75 * labelSize,
    width: textWidth(style.font, label.text, labelSize),
    height: labelSize,
  }));
  const name = (comment: Comment, index: number) => `comment ${index + 1} (${comment.target})`;
  drawing.comments.forEach((comment, index) => {
    const id = name(comment, index);
    const target = drawing.shapes.find((shape) => shape.id === comment.target);
    const first = comment.leader[0];
    const last = comment.leader.at(-1);
    const leaderOk =
      target !== undefined &&
      first !== undefined &&
      last !== undefined &&
      onOutline(target, first) &&
      near(last.x, comment.x) &&
      near(last.y, comment.y + comment.height / 2);
    if (!leaderOk)
      add("comment-attached", id, "Пунктир не соединяет контур фигуры и середину скобки");

    const leader = comment.leader
      .slice(1)
      .map((point, i): [Point, Point] => [comment.leader[i] ?? point, point]);
    for (const shape of drawing.shapes) {
      if (rectsOverlap(comment, shape))
        add("comment-overlap", id, `Комментарий накрывает ${shape.id}`);
      if (shape.id !== comment.target && leader.some((s) => segmentThroughShape(s, shape))) {
        add("comment-overlap", id, `Пунктир проходит через ${shape.id}`);
      }
    }
    if (labelRects.some((label) => rectsOverlap(comment, label)))
      add("comment-overlap", id, "Комментарий накрывает подпись");
    drawing.comments.forEach((other, j) => {
      if (j > index && rectsOverlap(comment, other))
        add("comment-overlap", id, `Комментарий накрывает ${name(other, j)}`);
    });
    drawing.lines.forEach((line, j) => {
      if (segments(line).some((s) => segmentThroughRect(s, comment)))
        add("comment-overlap", id, `Линия ${j + 1} проходит через комментарий`);
    });

    const fits =
      comment.lines.length * style.lineHeight + 2 * rules.paddingY <= comment.height + epsilon &&
      comment.lines.every(
        (line) => lineWidth(line, style) + 2 * commentPaddingX(rules) <= comment.width + epsilon,
      );
    if (!fits) add("text-fits", id, "Текст не помещается в комментарий");
  });
}

/** Расстояние от точки до отрезка. */
function distanceToSegment(p: Point, [a, b]: readonly [Point, Point]): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length2 = dx * dx + dy * dy;
  const t =
    length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Соединители: один диаметр, не накрывают фигуры и друг друга, линии не заходят внутрь окружности. */
function checkConnectors(
  drawing: Drawing,
  add: (rule: GostRule, target: string, message: string) => void,
) {
  const first = drawing.connectors[0];
  drawing.connectors.forEach((connector, index) => {
    const id = `connector ${connector.label} (${connector.role})`;
    if (first && !near(connector.diameter, first.diameter))
      add("connector-size", id, `Диаметр ${connector.diameter} мм, у первого ${first.diameter} мм`);
    const r = connector.diameter / 2;
    const box: Rect = { x: connector.x - r, y: connector.y - r, width: 2 * r, height: 2 * r };
    for (const shape of drawing.shapes) {
      if (rectsOverlap(box, shape)) add("shapes-overlap", id, `Соединитель накрывает ${shape.id}`);
    }
    for (const comment of drawing.comments) {
      if (rectsOverlap(box, comment))
        add("shapes-overlap", id, "Соединитель накрывает комментарий");
    }
    drawing.connectors.forEach((other, j) => {
      if (
        j > index &&
        Math.hypot(other.x - connector.x, other.y - connector.y) < r + other.diameter / 2 - epsilon
      )
        add("shapes-overlap", id, `Соединитель накрывает соединитель ${other.label}`);
    });
    drawing.lines.forEach((line, j) => {
      if (segments(line).some((s) => distanceToSegment(connector, s) < r - epsilon))
        add(
          "line-through-connector",
          lineName(j),
          `Линия проходит через соединитель ${connector.label}`,
        );
    });
  });
}

/** У шестиугольника основной вход сверху, возврат слева и два подписанных выхода. */
function loopPortsFit(
  shape: Shape,
  entries: readonly FlowLine[],
  exits: readonly FlowLine[],
): boolean {
  const y = shape.y + shape.height / 2;
  const x = centerX(shape);
  const ends = entries.map((entry) => entry.points.at(-1));
  const top = ends.filter((end) => end && near(end.x, x) && near(end.y, shape.y)).length;
  const left = ends.filter((end) => end && near(end.x, shape.x) && near(end.y, y)).length;
  const yes = exits.find((exit) => exit.exit === "да")?.points[0];
  const no = exits.find((exit) => exit.exit === "нет")?.points[0];
  return (
    top === 1 &&
    left <= 1 &&
    top + left === entries.length &&
    yes !== undefined &&
    near(yes.x, x) &&
    near(yes.y, shape.y + shape.height) &&
    no !== undefined &&
    near(no.x, shape.x + shape.width) &&
    near(no.y, y)
  );
}

/** Нарушения правил ГОСТ на чертеже; пустой список — чертёж по правилам. */
export function gostCheck(
  drawing: Drawing,
  arrowRule: ArrowRule = arrowOnLeftOrUp,
): GostViolation[] {
  const violations: GostViolation[] = [];
  const add = (rule: GostRule, target: string, message: string) =>
    violations.push({ rule, target, message });
  const firstDecision = drawing.shapes.find((shape) => shape.kind === "decision");
  const columns = new Map<string, Shape[]>();
  const legacyAxes = connectedAxes(drawing.lines);

  for (const shape of drawing.shapes) {
    if (!allowedSymbols.has(shape.kind)) {
      add("allowed-symbol", shape.id, `Символ «${shape.kind}» не разрешён в схеме программы`);
      continue;
    }
    const { rules } = drawing;
    const sizeOk =
      shape.kind === "decision"
        ? near(shape.width, decisionWidth(shape.height)) &&
          shape.height >= rules.decisionMinHeight - epsilon &&
          near(shape.width, firstDecision?.width ?? shape.width) &&
          near(shape.height, firstDecision?.height ?? shape.height)
        : shape.width >= minBlockWidth(shape.kind, shape.height, rules) - epsilon &&
          shape.height >= rules.blockMinHeight - epsilon;
    if (!sizeOk) {
      add("symbol-size", shape.id, `Размер ${shape.width}×${shape.height} не по правилам вида`);
    }

    const exits = drawing.lines.filter((line) => line.from === shape.id);
    const entries = drawing.lines.filter((line) => line.to === shape.id);
    if (shape.kind === "decision" || shape.kind === "preparation") {
      const labels = exits.map((line) => line.exit ?? "").sort((a, b) => a.localeCompare(b));
      if (labels.length !== 2 || labels[0] !== "да" || labels[1] !== "нет") {
        add(
          "decision-exits",
          shape.id,
          `У фигуры выходы [${labels.join(", ")}], нужны «да» и «нет»`,
        );
      }
    }
    if (shape.kind === "preparation" && !loopPortsFit(shape, entries, exits)) {
      add("loop-ports", shape.id, "Линии примыкают к неверным точкам шестиугольника");
    }
    if (shape.kind !== "decision") {
      const axis =
        shape.axisId === undefined
          ? `x:${(legacyAxes.get(shape.id) ?? centerX(shape)).toFixed(3)}`
          : `axis:${shape.axisId}`;
      const column = columns.get(axis);
      if (column) column.push(shape);
      else columns.set(axis, [shape]);
    }
    if (shape.role !== "start" && entries.length === 0)
      add("has-entry", shape.id, "У фигуры нет входа");
    if (shape.role !== "end" && exits.length === 0)
      add("has-exit", shape.id, "У фигуры нет выхода");

    if (!textFits(shape.kind, shape.width, shape.height, shape.lines, drawing.style, rules)) {
      add("text-fits", shape.id, "Текст не помещается в фигуру");
    }
  }

  // Процессы, данные и терминаторы — одной высоты на всю схему.
  const blocks = drawing.shapes.filter(
    (shape) => shape.kind !== "decision" && allowedSymbols.has(shape.kind),
  );
  const height = blocks[0]?.height;
  for (const shape of blocks) {
    if (height !== undefined && !near(shape.height, height)) {
      add("block-height", shape.id, `Высота ${shape.height} мм, у остальных блоков ${height} мм`);
    }
  }

  for (const column of columns.values()) {
    const data = column.find((shape) => shape.kind === "data");
    const reference = data ?? column[0];
    if (!reference) continue;
    for (const shape of column) {
      const expected =
        data && shape.kind !== "data" ? processWidthOnDataAxis(data.width) : reference.width;
      if (!near(shape.width, expected) || !near(centerX(shape), centerX(reference))) {
        add("column-width", shape.id, "Края блока не выровнены по фигурам на общей оси");
      }
    }
  }

  drawing.lines.forEach((line, index) => {
    if (segments(line).some(([p, q]) => !near(p.x, q.x) && !near(p.y, q.y))) {
      add("orthogonal-lines", lineName(index), "Линия идёт не по горизонтали и вертикали");
    }
    if (line.arrows.join() !== arrowsOf(line.points, arrowRule).join()) {
      add("arrows", lineName(index), "Стрелки не по правилу");
    }
    for (const shape of drawing.shapes) {
      if (segments(line).some((segment) => segmentThroughShape(segment, shape))) {
        add("line-through-shape", lineName(index), `Линия проходит через фигуру ${shape.id}`);
      }
    }
  });

  drawing.shapes.forEach((a, i) => {
    for (const b of drawing.shapes.slice(i + 1)) {
      if (overlap(a, b)) add("shapes-overlap", a.id, `Фигура пересекается с ${b.id}`);
    }
  });

  checkComments(drawing, add);
  checkConnectors(drawing, add);
  return violations;
}
