// Чертёж → строка SVG. Только через строитель svg-builder.ts.
import type { Comment, Connector, Drawing, FlowLine, Shape } from "../drawing.ts";
import { bracketArm, commentPaddingX } from "../layout/comments.ts";
import { mathFont, mathGlyphs } from "../layout/fonts/font-metrics.ts";
import { labelLineHeight, type TextLine, type TextStyle } from "../layout/symbols.ts";
import {
  el,
  formatNumber as n,
  serialize,
  type SvgAttributes,
  type SvgChild,
  type SvgNode,
} from "./svg-builder.ts";
import { outline, pointKey, points } from "./shape-outline.ts";

const ink = "#000";
const paper = "#fff";
const textInk = "#222";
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

function captionText(
  lines: readonly TextLine[],
  x: number,
  centerY: number,
  style: TextStyle,
): SvgNode[] {
  const { size, supScale } = style;
  const lineHeight = labelLineHeight(lines, style);
  const top = centerY - (lines.length * lineHeight) / 2;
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
    return el("text", { x, y: baseline }, children);
  });
}

function shapeText(shape: Shape, drawing: Drawing): SvgNode[] {
  return captionText(
    shape.lines,
    shape.x + shape.width / 2,
    shape.y + shape.height / 2,
    drawing.style,
  );
}

/** Строки текста по левому краю внутри скобки, по центру по высоте. */
function commentText(comment: Comment, drawing: Drawing): SvgNode[] {
  const left = comment.x + commentPaddingX(drawing.rules);
  return captionText(comment.lines, left, comment.y + comment.height / 2, drawing.style);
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
    el("path", { d }),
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
  // Квадратный конец задан группой линий; `butt` — у линий со стрелкой.
  const lineCap: SvgAttributes =
    arrows.length > 0 || startsAtArrow ? { "stroke-linecap": "butt" } : {};
  // Пометки блоков на пути линии: по ним интерфейс находит линии блока.
  const marks: SvgAttributes = {
    ...(line.from === undefined ? {} : { "data-from": line.from }),
    ...(line.to === undefined ? {} : { "data-to": line.to }),
  };
  return [el("path", { d: commands.join(" "), ...lineCap, ...marks }), ...arrows];
}

/**
 * SVG чертежа: `viewBox` в мм чертежа (1:1), размеры — в мм с масштабом `scale`.
 * Лист для отчёта получает размер, с которым его вставляют в документ; при `scale = 1`
 * печать в масштабе 100 % даёт размеры чертежа.
 *
 * Общие стили — на группах, а не в каждом блоке: так лист вдвое легче. Структуру блока
 * `<g data-block-id><g>контур</g><g>надпись</g></g>` читает интерфейс (подсветка, сетка).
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
  // Шрифт, кегль и выравнивание по центру наследуются от группы фигур.
  const text = (nodes: SvgNode[], extra: SvgAttributes = {}) =>
    el("g", { fill: textInk, stroke: "none", ...extra }, nodes);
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
            "stroke-linecap": "square",
          },
          drawing.lines.flatMap((line) => flowLine(line, drawing.strokeWidth, arrowEndpoints)),
        ),
        el(
          "g",
          {
            fill: paper,
            stroke: ink,
            "stroke-width": 2 * drawing.strokeWidth,
            "font-family": family,
            "font-size": style.size,
            "text-anchor": "middle",
          },
          [
            ...drawing.shapes.map((shape) =>
              el("g", { "data-block-id": shape.id }, [
                el("g", {}, outline(shape)),
                text(shapeText(shape, drawing)),
              ]),
            ),
            ...drawing.comments.map((comment) =>
              el("g", { "data-comment-for": comment.target }, [
                el(
                  "g",
                  { fill: "none", "stroke-width": drawing.strokeWidth },
                  commentOutline(comment, drawing),
                ),
                text(commentText(comment, drawing), { "text-anchor": "start" }),
              ]),
            ),
            ...drawing.connectors.map((item) => connector(item, drawing, (nodes) => text(nodes))),
            ...(drawing.labels.length > 0
              ? [
                  text(
                    drawing.labels.map((label) =>
                      el("text", { x: label.x, y: label.y }, [label.text]),
                    ),
                    {
                      fill: ink,
                      "font-size": style.size * drawing.labelScale,
                      "text-anchor": "start",
                    },
                  ),
                ]
              : []),
          ],
        ),
      ],
    ),
  );
}
