// Раскладка `if`: ромб, нижняя ветка по оси, боковая справа или слева, слияние под ними.
import type { IfStep } from "../structure.ts";
import { axisLine, hasContent, line, place, type Box } from "./box.ts";
import { defaultIfPlacement, otherBranch, type IfPlacement } from "./branch.ts";
import type { LayoutContext } from "./context.ts";
import { downLabel, labelWidth, rightLabel } from "./labels.ts";

export function ifBox(
  context: LayoutContext,
  stepAtDecision: IfStep,
  down: Box,
  aside: Box,
  placement?: IfPlacement,
): Box {
  const { options } = context;
  const { gap, side, step, exitGap } = options;
  const { down: downExit, side: lateral } = placement ?? defaultIfPlacement;
  const sideExit = otherBranch(downExit);
  const sign = lateral === "left" ? -1 : 1;
  const result = context.decision(stepAtDecision);
  const [decision] = result.shapes;
  if (!decision) throw new Error("нет ромба");
  const half = decision.width / 2;
  const middle = decision.height / 2;
  const bottom = decision.height;
  const corner = { x: sign * half, y: middle };
  const branchTop = bottom + exitGap;
  const sideLabel = rightLabel(options, half, middle, sideExit);
  const sideLabelWidth = labelWidth(options, sideExit);
  const label = sign > 0 ? sideLabel : { ...sideLabel, x: -sideLabel.x - sideLabelWidth };
  const hasDown = hasContent(down);
  const hasAside = hasContent(aside);
  // Боковая ветка — один переход без блоков: линия идёт прямо из вершины ромба.
  const bare = placement && aside.height === 0 && aside.jumps[0];
  const compactAside =
    placement !== undefined &&
    !hasDown &&
    !aside.fallsThrough &&
    (bare || middle + gap + aside.height <= branchTop);
  result.fallsThrough = down.fallsThrough || aside.fallsThrough;

  if (bare) {
    result.jumps.push({
      ...bare,
      start: corner,
      from: decision.id,
      exit: sideExit,
      side: lateral,
    });
  }

  result.exit = undefined;
  let downBottom = bottom;
  if (hasDown) {
    result.lines.push(axisLine(bottom, branchTop, decision.id, down.entry, downExit));
    place(result, down, 0, branchTop);
    downBottom = branchTop + down.height;
  }

  const axis = bare
    ? corner.x
    : sign *
      Math.max(
        half + side,
        sideLabel.x + sideLabelWidth + step,
        (sign > 0 ? down.shapeMaxX - aside.shapeMinX : aside.shapeMaxX - down.shapeMinX) + side,
        (sign > 0 ? down.maxX - aside.minX : aside.maxX - down.minX) + step,
      );
  let sideBottom = middle;
  if (hasAside && !bare) {
    const sideTop = compactAside
      ? middle + gap
      : hasDown && (down.jumps.length > 0 || aside.jumps.length > 0)
        ? downBottom + gap
        : branchTop;
    result.lines.push(
      line(
        [corner, { x: axis, y: middle }, { x: axis, y: sideTop }],
        decision.id,
        aside.entry,
        sideExit,
      ),
    );
    const firstJump = result.jumps.length;
    place(result, aside, axis, sideTop);
    if (placement && !aside.fallsThrough) {
      for (const [i, jump] of result.jumps.slice(firstJump).entries()) {
        if (!jump.side) result.jumps[firstJump + i] = { ...jump, side: lateral };
      }
    }
    sideBottom = sideTop + aside.height;
  }

  result.minX = Math.min(result.minX, axis, label.x);
  result.maxX = Math.max(result.maxX, axis, label.x + sideLabelWidth);
  if (compactAside) {
    result.exit = decision.id;
    result.exitBranch = downExit;
    result.labels.push(label);
    return result;
  }

  const merge = Math.max(downBottom, sideBottom) + gap;
  result.labels.push(downLabel(options, bottom, hasDown ? branchTop : merge, downExit), label);
  if (down.fallsThrough) {
    result.lines.push(
      hasDown
        ? axisLine(downBottom, merge, down.exit)
        : axisLine(bottom, merge, decision.id, undefined, downExit),
    );
  }
  if (aside.fallsThrough) {
    const tail = [
      { x: axis, y: merge },
      { x: 0, y: merge },
    ];
    result.lines.push(
      hasAside
        ? line([{ x: axis, y: sideBottom }, ...tail], aside.exit)
        : line([corner, { x: axis, y: middle }, ...tail], decision.id, undefined, sideExit),
    );
  }
  result.height = merge;
  return result;
}
