// Шаги одной оси → коробка: последовательность, ширины колонок, коробка каждого шага.
import type { CaseStep, Step, StepBase } from "../structure.ts";
import { axisLine, emptyBox, place, type Box } from "./box.ts";
import { attachBlockComment, attachConstructComment } from "./comments.ts";
import type { LayoutContext } from "./context.ts";
import { ifBox } from "./if-box.ts";
import { downLabel } from "./labels.ts";
import { forBox, repeatBox, whileBox } from "./loop-box.ts";
import { caseBox } from "./case-box.ts";
import type { AxisWidths, PendingBlock } from "./measure.ts";
import { axisSteps, ifBranches, isBlock } from "./steps.ts";
import { columnWidths } from "./symbol-geometry.ts";

/**
 * Коробки одна под другой. Переход без блока продолжает последнюю фигуру.
 * Выступы комментариев раздвигают соседей; выступ первой и последней коробки становится
 * отрезком линии внутри последовательности, кроме выступа над «Началом».
 */
export function sequence(context: LayoutContext, boxes: readonly Box[]): Box {
  const { options } = context;
  const result = emptyBox();
  result.entry = boxes[0]?.entry;
  const topLevel = boxes[0]?.shapes.some((shape) => shape.role === "start");
  let previousOverhang = 0;
  for (const [index, box] of boxes.entries()) {
    const bareJump = box.height === 0 && box.jumps[0];
    if (bareJump) {
      result.jumps.push({ ...bareJump, from: result.exit, start: { x: 0, y: result.height } });
    } else {
      const exitBranch = box.entry === undefined ? undefined : boxes[index - 1]?.exitBranch;
      const overhang = previousOverhang + box.overhangTop;
      if (index === 0 && overhang > 0) {
        const startsProgram = box.shapes.some((s) => s.id === box.entry && s.role === "start");
        if (startsProgram) {
          result.overhangTop = overhang;
        } else {
          result.lines.push(axisLine(0, overhang, undefined, box.entry));
          result.height = overhang;
          result.entry = undefined;
        }
      }
      const spacing = exitBranch ? options.exitGap : index > 0 ? options.gap : 0;
      const top = result.height + spacing + (index > 0 ? overhang : 0);
      if (index > 0) {
        const link = axisLine(result.height, top, result.exit, box.entry, exitBranch);
        result.lines.push(topLevel ? { ...link, betweenSteps: true } : link);
        if (exitBranch) result.labels.push(downLabel(options, result.height, top, exitBranch));
      }
      place(result, box, 0, top);
      result.height = top + box.height;
    }
    result.exit = box.exit;
    result.fallsThrough = box.fallsThrough;
    if (!bareJump) previousOverhang = box.overhangBottom;
    if (!result.fallsThrough) break;
    const last = index === boxes.length - 1;
    if (box.exitBranch && boxes[index + 1]?.entry === undefined) {
      const bottom = result.height + Math.max(options.exitGap, last ? previousOverhang : 0);
      result.lines.push(axisLine(result.height, bottom, result.exit, undefined, box.exitBranch));
      result.labels.push(downLabel(options, result.height, bottom, box.exitBranch));
      result.height = bottom;
      result.exit = undefined;
    } else if (last && previousOverhang > 0) {
      result.lines.push(axisLine(result.height, result.height + previousOverhang, result.exit));
      result.height += previousOverhang;
      result.exit = undefined;
    }
  }
  return result;
}

/** Ширины колонок оси: по самым широким процессу или терминатору и блоку данных. */
export function axisWidths(
  context: LayoutContext,
  steps: readonly Step[],
  terminals: readonly PendingBlock[] = [],
): AxisWidths {
  let processAndTerminatorWidth = Math.max(0, ...terminals.map((block) => block.width));
  let dataWidth = 0;
  let hasData = false;
  for (const step of axisSteps(steps, context.placements.chosen)) {
    if (!isBlock(step)) continue;
    const block = context.measure.pending(step);
    if (block.kind === "data") {
      hasData = true;
      dataWidth = Math.max(dataWidth, block.width);
    } else {
      processAndTerminatorWidth = Math.max(processAndTerminatorWidth, block.width);
    }
  }
  return {
    id: context.nextAxisId(),
    ...columnWidths(dataWidth, processAndTerminatorWidth, hasData),
  };
}

/** Нижние ветки и тела циклов используют размеры той же вертикальной оси. */
export function column(
  context: LayoutContext,
  steps: readonly Step[],
  widths: AxisWidths,
  before: readonly PendingBlock[] = [],
  beforeComment?: { readonly comment?: readonly string[] },
): Box {
  return sequence(context, [
    ...before.map((block, i) => {
      const box = context.block(block, widths);
      return i === 0 && beforeComment ? withBlockComment(context, box, beforeComment) : box;
    }),
    ...steps.map((step) => stepBox(context, step, widths)),
  ]);
}

/** Коробка блока с комментарием справа (design, решение 3). */
function withBlockComment(
  context: LayoutContext,
  box: Box,
  item: { readonly comment?: readonly string[] },
): Box {
  const size = context.measure.comment(item);
  const [shape] = box.shapes;
  if (size && shape) attachBlockComment(context.options, box, shape, size);
  return box;
}

/** Комментарий ромба или шестиугольника — после сборки конструкции. */
function withConstructComment(
  context: LayoutContext,
  box: Box,
  step: Pick<StepBase, "comment">,
  target = box.entry,
): Box {
  const size = context.measure.comment(step);
  if (!size) return box;
  const shape = box.shapes.find(({ id }) => id === target);
  if (shape) attachConstructComment(context.options, box, shape, size);
  return box;
}

function selectionBox(context: LayoutContext, step: CaseStep, widths: AxisWidths): Box {
  const arms = step.arms.map((arm, index) => ({
    decision: context.decision(arm),
    body: column(context, arm.body, axisWidths(context, arm.body)),
    // Первый ромб общий для заголовка выбора и первой ветви.
    annotation:
      index === 0 && step.comment ? { comment: [...step.comment, ...(arm.comment ?? [])] } : arm,
  }));
  const box = caseBox(context.options, arms, column(context, step.otherwise, widths));
  for (const { decision, annotation } of arms)
    withConstructComment(context, box, annotation, decision.entry);
  return box;
}

/** Коробка одного шага. Порядок построения задаёт номера фигур и осей. */
function stepBox(context: LayoutContext, step: Step, widths: AxisWidths): Box {
  switch (step.kind) {
    case "if": {
      const placement = context.placements.get(step);
      const branches = ifBranches(step, placement);
      const down = column(context, branches.down, widths);
      const aside = column(context, branches.aside, axisWidths(context, branches.aside));
      context.placements.observe(step, down, aside);
      return withConstructComment(context, ifBox(context, step, down, aside, placement), step);
    }
    case "while":
    case "repeat": {
      const body = column(context, step.body, widths);
      const decision = context.decision(step);
      const box =
        step.kind === "while"
          ? whileBox(context, step, decision, body)
          : repeatBox(context, decision, body, step.line);
      return withConstructComment(context, box, step, decision.entry);
    }
    case "case":
      return selectionBox(context, step, widths);
    case "for":
      return withConstructComment(
        context,
        forBox(
          context,
          step,
          context.block(context.measure.pending(step), widths),
          column(context, step.body, widths),
          column(context, step.else, axisWidths(context, step.else)),
        ),
        step,
      );
    case "return":
    case "break":
    case "continue": {
      const box = isBlock(step)
        ? withBlockComment(context, context.block(context.measure.pending(step), widths), step)
        : emptyBox();
      // Переход уходит из-под комментария: выступ снизу — отрезок линии в коробке.
      if (box.overhangBottom > 0) {
        box.lines.push(axisLine(box.height, box.height + box.overhangBottom, box.exit));
        box.height += box.overhangBottom;
        box.overhangBottom = 0;
        box.exit = undefined;
      }
      box.jumps.push({
        kind: step.kind,
        targetLine: step.targetLine,
        start: { x: 0, y: box.height },
        from: box.exit,
      });
      box.exit = undefined;
      box.fallsThrough = false;
      return box;
    }
    default:
      return withBlockComment(context, context.block(context.measure.pending(step), widths), step);
  }
}
