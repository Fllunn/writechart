// Комментарий ГОСТ в коробке (design, решения 3 и 5): место под него резервирует коробка,
// поэтому боковые линии обходят комментарий, а пунктир не пересекает фигуры.
import type { Comment, Shape } from "../drawing.ts";
import { joinText, type TextPart } from "../text.ts";
import type { Box } from "./box.ts";
import type { LayoutOptions } from "./options.ts";
import { textWidth } from "./fonts/font-metrics.ts";
import { dataSkew, preparationSkew, type SymbolRules } from "./symbol-geometry.ts";
import { lineWidth, wrapText, type TextLine } from "./symbols.ts";

/** Ширина переноса комментария: 60 мм при кегле 3,5 мм. */
const commentLineWidthRatio = 60 / 3.5;

export interface CommentSize {
  readonly lines: readonly TextLine[];
  readonly width: number;
  readonly height: number;
}

type CommentOptions = Pick<LayoutOptions, "style" | "rules">;

/** Строки и размер комментария: строка кода — строка текста, длинная переносится по словам. */
/** Поле между скобкой и текстом: половина поля блока (≈ 2 мм при кегле 3,5 мм). */
export const commentPaddingX = (rules: Pick<SymbolRules, "paddingX">) => rules.paddingX / 2;

export function commentSize(
  { style, rules }: CommentOptions,
  text: readonly string[],
): CommentSize {
  const parts: TextPart[] = text.flatMap((row, i): TextPart[] =>
    i === 0 ? [...joinText(row)] : [{ kind: "break" }, ...joinText(row)],
  );
  const lines = wrapText(parts, commentLineWidthRatio * style.size, style);
  const textWidth = Math.max(0, ...lines.map((line) => lineWidth(line, style)));
  return {
    lines,
    width: textWidth + 2 * commentPaddingX(rules),
    height: lines.length * style.lineHeight + 2 * rules.paddingY,
  };
}

/** Длина горизонтальных «усов» скобки. */
export const bracketArm = (fontSize: number) => fontSize / 2;

function addComment(box: Box, comment: Comment): void {
  box.comments.push(comment);
  const right = comment.x + comment.width;
  box.maxX = Math.max(box.maxX, right);
  // Боковые линии отходят от комментария как от фигуры.
  box.shapeMaxX = Math.max(box.shapeMaxX, right);
  box.overhangTop = Math.max(box.overhangTop, -comment.y);
  box.overhangBottom = Math.max(box.overhangBottom, comment.y + comment.height - box.height);
}

/**
 * Комментарий блока справа на `side`, по центру по высоте. У «Начала» над ним ничего нет,
 * поэтому выступ сверху уходит в поле схемы.
 */
export function attachBlockComment(
  options: Pick<LayoutOptions, "side">,
  box: Box,
  shape: Shape,
  size: CommentSize,
): void {
  // У параллелограмма «Данные» правая сторона на середине высоты отступает на полскоса.
  const edge = shape.x + shape.width - (shape.kind === "data" ? dataSkew(shape.width) / 2 : 0);
  const x = shape.x + shape.width + options.side;
  const y = shape.y + shape.height / 2;
  addComment(box, {
    target: shape.id,
    x,
    y: y - size.height / 2,
    width: size.width,
    height: size.height,
    lines: size.lines,
    leader: [
      { x: edge, y },
      { x, y },
    ],
  });
}

type ConstructOptions = Pick<LayoutOptions, "side" | "step" | "style" | "labelScale">;

/**
 * Ближайшая свободная вертикаль справа от всего, что в коробке заходит в полосу `top`…`bottom`:
 * на `side` от фигур и комментариев, на `step` от линий и подписей.
 */
function freeRight(options: ConstructOptions, box: Box, top: number, bottom: number): number {
  const { side, step, style, labelScale } = options;
  const inBand = (y1: number, y2: number) => Math.max(y1, y2) > top && Math.min(y1, y2) < bottom;
  let x = -Infinity;
  for (const s of [...box.shapes, ...box.comments]) {
    if (inBand(s.y, s.y + s.height)) x = Math.max(x, s.x + s.width + side);
  }
  for (const line of box.lines) {
    line.points.forEach((p, i) => {
      const q = line.points[i + 1] ?? p;
      if (inBand(p.y, q.y) || (p.y === q.y && p.y > top && p.y < bottom)) {
        x = Math.max(x, p.x + step, q.x + step);
      }
    });
  }
  const labelSize = style.size * labelScale;
  for (const label of box.labels) {
    if (inBand(label.y - labelSize, label.y)) {
      x = Math.max(x, label.x + textWidth(style.font, label.text, labelSize) + step);
    }
  }
  return x;
}

/**
 * Комментарий ромба или шестиугольника: правая вершина — выход «нет», поэтому комментарий
 * правее всего, что конструкция занимает на его высоте, а пунктир от верхней правой стороны,
 * выше подписи «нет».
 */
export function attachConstructComment(
  options: ConstructOptions,
  box: Box,
  shape: Shape,
  size: CommentSize,
): void {
  const { style, labelScale } = options;
  const { x: left, y: top, width, height } = shape;
  const labelSize = style.size * labelScale;
  const dy = Math.max(0.1 * height, Math.min(height / 4, height / 2 - 1.7 * labelSize));
  const skew = shape.kind === "decision" ? width / 2 : preparationSkew(height);
  // Точка на верхней правой стороне: от угла (left + width − skew, top) к вершине (left + width, top + h/2).
  const edgeX = left + width - skew + (skew * dy) / (height / 2);
  const y = top + dy;
  const x = freeRight(options, box, y - size.height / 2, y + size.height / 2);
  addComment(box, {
    target: shape.id,
    x,
    y: y - size.height / 2,
    width: size.width,
    height: size.height,
    lines: size.lines,
    leader: [
      { x: edgeX, y },
      { x, y },
    ],
  });
}
