// Шаги одной оси → коробка: последовательность, ширины колонок, коробка каждого шага.
import type { Step } from "../structure.ts";
import { axisLine, emptyBox, place, type Box } from "./box.ts";
import type { LayoutContext } from "./context.ts";
import { ifBox } from "./if-box.ts";
import { downLabel } from "./labels.ts";
import { forBox, whileBox } from "./loop-box.ts";
import type { AxisWidths, PendingBlock } from "./measure.ts";
import { axisSteps, ifBranches, isBlock } from "./steps.ts";
import { columnWidths } from "./symbol-geometry.ts";

/** Коробки одна под другой. Переход без блока продолжает последнюю фигуру. */
export function sequence(context: LayoutContext, boxes: readonly Box[]): Box {
  const { options } = context;
  const result = emptyBox();
  result.entry = boxes[0]?.entry;
  for (const [index, box] of boxes.entries()) {
    const bareJump = box.height === 0 && box.jumps[0];
    if (bareJump) {
      result.jumps.push({ ...bareJump, from: result.exit, start: { x: 0, y: result.height } });
    } else {
      const exitBranch = box.entry === undefined ? undefined : boxes[index - 1]?.exitBranch;
      const top = result.height + (exitBranch ? options.exitGap : index > 0 ? options.gap : 0);
      if (index > 0) {
        result.lines.push(axisLine(result.height, top, result.exit, box.entry, exitBranch));
        if (exitBranch) result.labels.push(downLabel(options, result.height, top, exitBranch));
      }
      place(result, box, 0, top);
      result.height = top + box.height;
    }
    result.exit = box.exit;
    result.fallsThrough = box.fallsThrough;
    if (!result.fallsThrough) break;
    if (box.exitBranch && boxes[index + 1]?.entry === undefined) {
      const bottom = result.height + options.exitGap;
      result.lines.push(axisLine(result.height, bottom, result.exit, undefined, box.exitBranch));
      result.labels.push(downLabel(options, result.height, bottom, box.exitBranch));
      result.height = bottom;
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
): Box {
  return sequence(context, [
    ...before.map((block) => context.block(block, widths)),
    ...steps.map((step) => stepBox(context, step, widths)),
  ]);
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
      return ifBox(context, step, down, aside, placement);
    }
    case "while": {
      const body = column(context, step.body, widths);
      return whileBox(context, step, context.decision(step), body);
    }
    case "for":
      return forBox(
        context,
        step,
        context.block(context.measure.pending(step), widths),
        column(context, step.body, widths),
        column(context, step.else, axisWidths(context, step.else)),
      );
    case "return":
    case "break":
    case "continue": {
      const box = isBlock(step) ? context.block(context.measure.pending(step), widths) : emptyBox();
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
      return context.block(context.measure.pending(step), widths);
  }
}
