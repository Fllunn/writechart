// Структура → чертёж: своя раскладка вложенными коробками (design, решения 3, 19 и 21).
// Модули: steps — фигура и вложенные шаги каждого шага; measure — размеры до раскладки;
// columns — оси и последовательности; if-box, loop-box — конструкции; jumps — досрочные переходы;
// placement — выбор размещения веток if; crossings — оценка варианта.
import { arrowsOf, type Drawing } from "../drawing.ts";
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

/** Основная программа и подпрограммы одна под другой. */
function drawProgram(context: LayoutContext, program: Program): Drawing {
  const { margin, arrowRule, style, rules, strokeWidth, labelScale } = context.options;
  const moved = emptyBox();
  let top = margin;
  let width = 0;
  for (const [index, part] of [program, ...(program.subprograms ?? [])].entries()) {
    const start = context.measure.starts[index];
    if (!start) throw new Error("нет терминатора начала");
    const targetLine = "line" in part ? part.line : undefined;
    const box = layoutWithBestPlacements(context, part.body, () =>
      programPart(context, part.body, start, targetLine, "line" in part ? part : undefined),
    );
    place(moved, box, margin - box.minX, top + box.overhangTop);
    top += box.overhangTop + box.height + 2 * margin;
    width = Math.max(width, box.maxX - box.minX + 2 * margin);
  }
  return {
    width,
    height: top - margin,
    shapes: moved.shapes,
    lines: moved.lines.map((draft) => ({ ...draft, arrows: arrowsOf(draft.points, arrowRule) })),
    labels: moved.labels,
    comments: moved.comments,
    style,
    rules,
    strokeWidth,
    labelScale,
  };
}

/** Чертёж программы. Одинаковая структура даёт одинаковый чертёж. */
export function layout(program: Program, options: Partial<LayoutOptions> = {}): Drawing {
  const scale = (options.style?.size ?? defaultFontSize) / defaultFontSize;
  const context = new LayoutContext(
    {
      ...defaultLayoutOptions,
      gap: defaultLayoutOptions.gap * scale,
      exitGap: defaultLayoutOptions.exitGap * scale,
      ...options,
    },
    program,
  );
  return drawProgram(context, program);
}
