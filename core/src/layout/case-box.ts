import { axisLine, emptyBox, hasContent, line, place, type Box, type JumpSource } from "./box.ts";
import type { LayoutOptions } from "./options.ts";
import { downLabel, labelWidth, rightLabel } from "./labels.ts";
import { rightLane, routeJumps } from "./jumps.ts";

/** Последовательность проверок на оси «нет», с общим выходом у совпавших ветвей. */
export function caseBox(
  options: LayoutOptions,
  arms: readonly { readonly decision: Box; readonly body: Box }[],
  otherwise: Box,
): Box {
  const { gap, side, exitGap } = options;
  const result = emptyBox();
  const exits: JumpSource[] = [];
  let decisionBottom = 0;
  let previous: string | undefined;
  let top = 0;
  for (const { decision, body } of arms) {
    const [shape] = decision.shapes;
    if (!shape) throw new Error("нет ромба");
    if (previous) {
      result.lines.push(axisLine(decisionBottom, top, previous, shape.id, "no"));
      result.labels.push(downLabel(options, decisionBottom, top, "no"));
    } else {
      result.entry = shape.id;
    }
    place(result, decision, 0, top);
    const half = shape.width / 2;
    const middle = top + shape.height / 2;
    decisionBottom = top + shape.height;
    previous = shape.id;
    result.labels.push(rightLabel(options, half, middle, "yes"));

    if (hasContent(body)) {
      const x = half + side + labelWidth(options, "yes") - body.minX;
      const bodyTop = middle + exitGap + body.overhangTop;
      place(result, body, x, bodyTop);
      result.lines.push(
        line(
          [
            { x: half, y: middle },
            { x, y: middle },
            { x, y: bodyTop },
          ],
          shape.id,
          body.entry,
          "yes",
        ),
      );
      const bottom = bodyTop + body.height;
      if (body.fallsThrough) exits.push({ start: { x, y: bottom }, from: body.exit });
      top = Math.max(decisionBottom + exitGap, bottom + 2 * gap + body.overhangBottom);
    } else {
      exits.push({ start: { x: half, y: middle }, from: shape.id, exit: "yes" });
      top = decisionBottom + exitGap;
    }
  }
  const bottom = top + otherwise.height;
  const endY = bottom + gap;
  const hasElse = hasContent(otherwise);
  place(result, otherwise, 0, top);
  result.lines.push(
    axisLine(decisionBottom, hasElse ? top : endY, previous, otherwise.entry, "no"),
  );
  result.labels.push(downLabel(options, decisionBottom, top, "no"));
  if (hasElse) result.lines.push(axisLine(bottom, endY, otherwise.exit));
  const lane = rightLane(options, result) + labelWidth(options, "yes");
  routeJumps(options, result, exits, lane, { x: 0, y: endY });
  result.maxX = Math.max(result.maxX, lane);
  result.height = endY;
  return result;
}
