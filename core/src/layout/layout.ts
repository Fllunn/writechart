// Структура → чертёж: своя раскладка вложенными коробками (design, решения 3, 19 и 21).
// Модули: steps — фигура и вложенные шаги каждого шага; measure — размеры до раскладки;
// columns — оси и последовательности; if-box, loop-box — конструкции; jumps — досрочные переходы;
// placement — выбор размещения веток if; crossings — оценка варианта.
import { arrowOnEverySegment, arrowsOf, type Drawing } from "../drawing.ts";
import type { Program, Step } from "../structure.ts";
import { axisLine, emptyBox, place, type Box } from "./box.ts";
import { axisWidths, column } from "./columns.ts";
import { LayoutContext } from "./context.ts";
import { leftLane, rightLane, routeJumps, takeJumps } from "./jumps.ts";
import type { PendingBlock } from "./measure.ts";
import { defaultFontSize, defaultLayoutOptions, type LayoutOptions } from "./options.ts";
import { layoutWithBestPlacements } from "./placement.ts";

export { defaultLayoutOptions, type LayoutOptions } from "./options.ts";

/** Тело программы или подпрограммы между «Началом» и «Концом»; return ведут к «Концу». */
function programPart(
  context: LayoutContext,
  body: readonly Step[],
  start: PendingBlock,
  targetLine?: number,
  startComment?: { readonly comment?: readonly string[] },
): Box {
  const { options, measure } = context;
  const { gap } = options;
  const widths = axisWidths(context, body, [start, measure.end]);
  const result = column(context, body, widths, [start], startComment);
  const end = context.block(measure.end, widths);
  const returns = targetLine === undefined ? [] : takeJumps(result, targetLine, "return");
  const [onlyReturn] = returns;
  const direct =
    !result.fallsThrough &&
    returns.length === 1 &&
    onlyReturn?.start.x === 0 &&
    onlyReturn.start.y === result.height
      ? returns.pop()
      : undefined;
  // У бокового стыка оставляем по зазору от соседних фигур с каждой стороны.
  const target = { x: 0, y: result.height + (returns.length > 0 ? gap : 0) };
  const endTop = target.y + gap;
  const startY = result.fallsThrough || direct ? result.height : target.y;
  result.lines.push(axisLine(startY, endTop, direct?.from ?? result.exit, end.entry));
  const left = returns.filter((jump) => jump.side !== "right");
  const right = returns.filter((jump) => jump.side === "right");
  routeJumps(options, result, left, leftLane(options, result), target);
  routeJumps(options, result, right, rightLane(options, result), target);
  place(result, end, 0, endTop);
  result.height = endTop + end.height;
  return result;
}

/** Коробки основной программы и подпрограмм в порядке кода. */
function partBoxes(context: LayoutContext, program: Program): Box[] {
  return [program, ...(program.subprograms ?? [])].map((part, index) => {
    const start = context.measure.starts[index];
    if (!start) throw new Error("нет терминатора начала");
    const targetLine = "line" in part ? part.line : undefined;
    return layoutWithBestPlacements(context, part.body, () =>
      programPart(context, part.body, start, targetLine, "line" in part ? part : undefined),
    );
  });
}

/** Коробки одна под другой с полями: основная программа и подпрограммы на одном чертеже. */
function drawBoxes(options: LayoutOptions, boxes: readonly Box[]): Drawing {
  const { margin, arrowRule, style, rules, strokeWidth, labelScale } = options;
  const moved = emptyBox();
  let top = margin;
  // Общая ось для всех подпрограмм. Одиночный чертёж сохраняет компактные поля.
  let left = 0;
  let right = 0;
  for (const box of boxes) {
    left = Math.max(left, -box.minX);
    right = Math.max(right, box.maxX);
  }
  const axis = margin + (boxes.length > 1 ? Math.max(left, right) : left);
  const width = boxes.length > 1 ? 2 * axis : axis + right + margin;
  for (const box of boxes) {
    place(moved, box, axis, top + box.overhangTop);
    top += box.overhangTop + box.height + 2 * margin;
  }
  return {
    width,
    height: top - margin,
    shapes: moved.shapes,
    lines: moved.lines.map((draft) => ({ ...draft, arrows: arrowsOf(draft.points, arrowRule) })),
    labels: moved.labels,
    comments: moved.comments,
    connectors: [],
    style,
    rules,
    strokeWidth,
    labelScale,
  };
}

function layoutContext(program: Program, options: Partial<LayoutOptions>): LayoutContext {
  const scale = (options.style?.size ?? defaultFontSize) / defaultFontSize;
  return new LayoutContext(
    {
      ...defaultLayoutOptions,
      gap: defaultLayoutOptions.gap * scale,
      exitGap: defaultLayoutOptions.exitGap * scale,
      arrowRule:
        options.appearance?.arrows === "all" ? arrowOnEverySegment : defaultLayoutOptions.arrowRule,
      ...options,
    },
    program,
  );
}

/** Чертёж программы. Одинаковая структура даёт одинаковый чертёж. */
export function layout(program: Program, options: Partial<LayoutOptions> = {}): Drawing {
  const context = layoutContext(program, options);
  return drawBoxes(context.options, partBoxes(context, program));
}

/** Чертёж программы целиком и чертёж каждой части отдельно — для разбиения на листы. */
export interface LayoutParts {
  readonly whole: Drawing;
  readonly parts: readonly Drawing[];
  readonly options: LayoutOptions;
}

/** То же, что `layout`, плюс чертежи частей: основная программа и каждая подпрограмма со своими полями. */
export function layoutParts(program: Program, options: Partial<LayoutOptions> = {}): LayoutParts {
  const context = layoutContext(program, options);
  const boxes = partBoxes(context, program);
  return {
    whole: drawBoxes(context.options, boxes),
    parts: boxes.map((box) => drawBoxes(context.options, [box])),
    options: context.options,
  };
}
