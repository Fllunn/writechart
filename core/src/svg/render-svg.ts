// Чертёж → строка SVG. Только через строитель svg-builder.ts.
import type { Comment, Connector, Drawing, FlowLine, Point, Shape } from "../drawing.ts";
import { bracketArm, commentPaddingX } from "../layout/comments.ts";
import { mathFont, mathGlyphs } from "../layout/fonts/font-metrics.ts";
import { dataSkew, predefinedInset, preparationSkew } from "../layout/symbol-geometry.ts";
import { labelLineHeight, type TextLine, type TextStyle } from "../layout/symbols.ts";
import {
  el,
  formatNumber as n,
  serialize,
  type SvgAttributes,
  type SvgChild,
  type SvgNode,
} from "./svg-builder.ts";

const ink = "#000";
const paper = "#fff";
const textInk = "#222";
const dash = "2 1";
/** Базовая линия текста ниже середины строки на треть кегля: так по середине — центр заглавных букв. */
const capCenter = 0.35;

const signs = new RegExp(`([${mathGlyphs.join("")}])`, "u");

/** Отдельный шрифт каждого знака сохраняет обычный текст при растеризации SVG. */
function captionRuns(text: string): SvgChild[] {
  return text
    .split(signs)
    .map((part, i) =>
      i % 2 === 0
        ? part
        : el("tspan", { "font-family": `${mathFont}, Times New Roman, serif` }, [part]),
    );
}

const pointKey = (point: Point) => `${n(point.x)},${n(point.y)}`;
const points = (list: readonly Point[]) => list.map(pointKey).join(" ");

function outline(shape: Shape): SvgNode[] {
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

function captionText(
  lines: readonly TextLine[],
  x: number,
  centerY: number,
  style: TextStyle,
  centered: boolean,
): SvgNode[] {
  const { size, supScale } = style;
  const lineHeight = labelLineHeight(lines, style);
  const top = centerY - (lines.length * lineHeight) / 2;
  const anchor: SvgAttributes = centered ? { "text-anchor": "middle" } : {};
  return lines.map((line, i) => {
    // Базовая линия: середина строки плюс треть кегля — центр заглавных букв.
    const baseline = top + (i + 0.5) * lineHeight + size * capCenter;
    const children = line.flatMap((part): SvgChild[] => {
      const runs = captionRuns(part.text);
      if (part.kind === "text") return runs;
      return [
        el(
          "tspan",
          {
            "baseline-shift": part.kind === "sup" ? "super" : "sub",
            "font-size": size * supScale,
          },
          runs,
        ),
      ];
    });
    return el("text", { x, y: baseline, ...anchor }, children);
  });
}

function shapeText(shape: Shape, drawing: Drawing): SvgNode[] {
  return captionText(
    shape.lines,
    shape.x + shape.width / 2,
    shape.y + shape.height / 2,
    drawing.style,
    true,
  );
}

/** Строки текста по левому краю внутри скобки, по центру по высоте. */
function commentText(comment: Comment, drawing: Drawing): SvgNode[] {
  const left = comment.x + commentPaddingX(drawing.rules);
  return captionText(comment.lines, left, comment.y + comment.height / 2, drawing.style, false);
}

/** Скобка «[» и пунктир без стрелок; пунктир `3 3` в пикселях draw.io (пиксель — кегль / 12). */
function commentOutline(comment: Comment, drawing: Drawing): SvgNode[] {
  const { x, y, height: h, leader } = comment;
  const arm = bracketArm(drawing.style.size);
  const px = drawing.style.size / 12;
  return [
    el("path", { d: `M ${n(x + arm)} ${n(y)} H ${n(x)} V ${n(y + h)} H ${n(x + arm)}` }),
    el("path", {
      d: leader.map((p, i) => `${i === 0 ? "M" : "L"} ${n(p.x)} ${n(p.y)}`).join(" "),
      "stroke-dasharray": `${n(3 * px)} ${n(3 * px)}`,
    }),
  ];
}

/** Окружность соединителя двумя дугами `path`, как полуокружности терминатора, и метка по центру. */
function connector(
  item: Connector,
  drawing: Drawing,
  text: (nodes: SvgNode[]) => SvgNode,
): SvgNode {
  const { x, y, diameter } = item;
  const r = diameter / 2;
  const d = [
    `M ${n(x - r)} ${n(y)}`,
    `A ${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}`,
    `A ${n(r)} ${n(r)} 0 0 1 ${n(x - r)} ${n(y)}`,
    "Z",
  ].join(" ");
  const baseline = y + drawing.style.size * capCenter;
  return el("g", {}, [
    el("g", { fill: paper, stroke: ink, "stroke-width": 2 * drawing.strokeWidth }, [
      el("path", { d }),
    ]),
    text([el("text", { x, y: baseline, "text-anchor": "middle" }, [item.label])]),
  ]);
}

/** Отрезок со стрелкой заканчивается у выреза. На повороте линия продолжает идти от угла. */
function flowLine(
  line: FlowLine,
  strokeWidth: number,
  arrowEndpoints: ReadonlySet<string>,
): SvgNode[] {
  const arrowAt = new Set(line.arrows);
  const tipOffset = 1.118 * strokeWidth;
  const arrowLength = 7 * strokeWidth;
  const arrowHalfWidth = arrowLength / 2;
  const commands: string[] = [];
  const arrows: SvgNode[] = [];
  line.points.forEach((point, index) => {
    const before = line.points[index - 1];
    if (!before) {
      commands.push(`M ${n(point.x)} ${n(point.y)}`);
      return;
    }
    if (!arrowAt.has(index)) {
      commands.push(`L ${n(point.x)} ${n(point.y)}`);
      return;
    }
    const length = Math.hypot(point.x - before.x, point.y - before.y) || 1;
    const [ux, uy] = [(point.x - before.x) / length, (point.y - before.y) / length];
    const tip = { x: point.x - ux * tipOffset, y: point.y - uy * tipOffset };
    const base = { x: tip.x - ux * arrowLength, y: tip.y - uy * arrowLength };
    const notch = {
      x: tip.x - ux * arrowLength * 0.75,
      y: tip.y - uy * arrowLength * 0.75,
    };
    commands.push(`L ${n(notch.x)} ${n(notch.y)}`);
    if (index < line.points.length - 1) commands.push(`M ${n(point.x)} ${n(point.y)}`);
    arrows.push(
      el("polygon", {
        points: points([
          tip,
          { x: base.x - uy * arrowHalfWidth, y: base.y + ux * arrowHalfWidth },
          notch,
          { x: base.x + uy * arrowHalfWidth, y: base.y - ux * arrowHalfWidth },
        ]),
        fill: ink,
        "stroke-miterlimit": 10,
      }),
    );
  });
  const start = line.points[0];
  const startsAtArrow = start !== undefined && arrowEndpoints.has(pointKey(start));
  const lineCap = arrows.length > 0 || startsAtArrow ? "butt" : "square";
  // Пометки блоков на пути линии: по ним интерфейс находит линии блока.
  const marks: SvgAttributes = {
    ...(line.from === undefined ? {} : { "data-from": line.from }),
    ...(line.to === undefined ? {} : { "data-to": line.to }),
  };
  return [el("path", { d: commands.join(" "), "stroke-linecap": lineCap, ...marks }), ...arrows];
}

/**
 * SVG чертежа: `viewBox` в мм чертежа (1:1), размеры — в мм с масштабом `scale`.
 * Лист для отчёта получает размер, с которым его вставляют в документ; при `scale = 1`
 * печать в масштабе 100 % даёт размеры чертежа.
 */
export function renderSvg(drawing: Drawing, scale = 1): string {
  const { style } = drawing;
  const arrowEndpoints = new Set<string>();
  for (const line of drawing.lines) {
    const lastIndex = line.points.length - 1;
    const end = line.points[lastIndex];
    if (end && line.arrows.includes(lastIndex)) arrowEndpoints.add(pointKey(end));
  }
  // Знаков, которых нет в шрифте (≤, ⌊), браузер ищет дальше по списку.
  const family = `${style.font.family}, Times New Roman, serif`;
  const text = (nodes: SvgNode[], color = textInk, size = style.size) =>
    el("g", { fill: color, stroke: "none", "font-family": family, "font-size": size }, nodes);
  return serialize(
    el(
      "svg",
      {
        xmlns: "http://www.w3.org/2000/svg",
        width: `${n(drawing.width * scale)}mm`,
        height: `${n(drawing.height * scale)}mm`,
        viewBox: `0 0 ${n(drawing.width)} ${n(drawing.height)}`,
      },
      [
        el(
          "g",
          {
            fill: "none",
            stroke: ink,
            "stroke-width": drawing.strokeWidth,
          },
          drawing.lines.flatMap((line) => flowLine(line, drawing.strokeWidth, arrowEndpoints)),
        ),
        ...drawing.shapes.map((shape) =>
          el("g", { "data-block-id": shape.id }, [
            el(
              "g",
              { fill: paper, stroke: ink, "stroke-width": 2 * drawing.strokeWidth },
              outline(shape),
            ),
            text(shapeText(shape, drawing)),
          ]),
        ),
        ...drawing.comments.map((comment) =>
          el("g", { "data-comment-for": comment.target }, [
            el(
              "g",
              { fill: "none", stroke: ink, "stroke-width": drawing.strokeWidth },
              commentOutline(comment, drawing),
            ),
            text(commentText(comment, drawing)),
          ]),
        ),
        ...drawing.connectors.map((item) => connector(item, drawing, (nodes) => text(nodes))),
        ...(drawing.labels.length > 0
          ? [
              text(
                drawing.labels.map((label) => el("text", { x: label.x, y: label.y }, [label.text])),
                ink,
                style.size * drawing.labelScale,
              ),
            ]
          : []),
      ],
    ),
  );
}
