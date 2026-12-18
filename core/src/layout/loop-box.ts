// Раскладка циклов с условием перед телом или после него и циклов со счётчиком.
import type { ForStep, WhileStep } from "../structure.ts";
import { axisLine, emptyBox, hasContent, line, place, type Box, type JumpSource } from "./box.ts";
import type { LayoutContext } from "./context.ts";
import { breakLanes, connectBreaks, leftLane, routeJumps, takeJumps } from "./jumps.ts";
import { downLabel, labelWidth, rightLabel } from "./labels.ts";

export function whileBox(context: LayoutContext, loop: WhileStep, symbol: Box, body: Box): Box {
  const { options } = context;
  const { gap, side, step, exitGap } = options;
  const decision = symbol.shapes[0];
  if (!decision) throw new Error("нет ромба");
  const half = decision.width / 2;
  const top = gap;
  const middle = top + decision.height / 2;
  const bottomOfDecision = top + decision.height;
  const hasBody = hasContent(body);

  const result = emptyBox();
  // Возврат входит в линию над ромбом.
  result.lines.push(axisLine(0, gap, undefined, decision.id));
  place(result, symbol, 0, top);

  let bodyBottom = bottomOfDecision;
  if (hasBody) {
    const bodyTop = bottomOfDecision + exitGap;
    result.lines.push(axisLine(bottomOfDecision, bodyTop, decision.id, body.entry, "yes"));
    place(result, body, 0, bodyTop);
    bodyBottom = bodyTop + body.height;
  }

  // Возврат: вниз, влево (на `side` от фигур и на `step` от линий), вверх, вправо в линию над ромбом.
  const breaks = takeJumps(result, loop.line, "break");
  const lanes = breakLanes(options, result, breaks);
  const backY = bodyBottom + gap;
  const backX = Math.min(
    Math.min(body.shapeMinX, -half) - side,
    Math.min(body.minX, 0) - step,
    lanes?.left === undefined ? 0 : lanes.left - step,
  );
  const continues = takeJumps(result, loop.line, "continue");
  if (body.fallsThrough) {
    result.lines.push(
      line(
        [
          { x: 0, y: bodyBottom },
          { x: 0, y: backY },
          { x: backX, y: backY },
          { x: backX, y: 0 },
          { x: 0, y: 0 },
        ],
        hasBody ? body.exit : decision.id,
        undefined,
        hasBody ? undefined : "yes",
      ),
    );
    for (const { start, from, exit } of continues) {
      const y = exit ? start.y : start.y + gap / 2;
      const lane = { x: backX, y };
      result.lines.push(
        line(exit ? [start, lane] : [start, { x: start.x, y }, lane], from, undefined, exit),
      );
    }
  } else {
    routeJumps(options, result, continues, backX, { x: 0, y: 0 });
  }

  // Выход «нет»: вправо правее тела, вниз ниже возврата, влево в линию под циклом.
  const noLabel = rightLabel(options, half, middle);
  const exitY = backY + (lanes ? 2 * gap : gap);
  const noX = Math.max(
    Math.max(hasBody ? body.shapeMaxX : 0, half) + side,
    noLabel.x + labelWidth(options, "no") + step,
    (hasBody ? body.maxX : 0) + step,
    lanes ? lanes.right + step : 0,
  );
  result.lines.push(
    line(
      [
        { x: half, y: middle },
        { x: noX, y: middle },
        { x: noX, y: exitY },
        { x: 0, y: exitY },
      ],
      decision.id,
      undefined,
      "no",
    ),
  );
  result.labels.push(
    downLabel(options, bottomOfDecision, hasBody ? bottomOfDecision + exitGap : backY),
    noLabel,
  );

  if (body.fallsThrough) result.minX = Math.min(result.minX, backX);
  result.maxX = Math.max(result.maxX, noX);
  result.height = exitY;
  connectBreaks(options, result, breaks, bodyBottom, lanes);
  return result;
}

export function repeatBox(context: LayoutContext, symbol: Box, body: Box, loopLine: number): Box {
  const { options } = context;
  const { gap, step } = options;
  const [decision] = symbol.shapes;
  if (!decision) throw new Error("нет ромба");
  const result = emptyBox();
  const hasBody = hasContent(body);
  const bodyBottom = gap + body.height;
  const decisionTop = hasBody ? bodyBottom + gap : gap;

  result.lines.push(axisLine(0, gap, undefined, hasBody ? body.entry : decision.id));
  if (hasBody) {
    place(result, body, 0, gap);
    if (body.fallsThrough)
      result.lines.push(axisLine(bodyBottom, decisionTop, body.exit, decision.id));
  }
  place(result, symbol, 0, decisionTop);
  const half = decision.width / 2;
  const middle = decisionTop + decision.height / 2;
  const label = rightLabel(options, half, middle);
  const labelX = -label.x - labelWidth(options, "no");
  const continues = takeJumps(result, loopLine, "continue");
  routeJumps(
    options,
    result,
    continues,
    leftLane(options, result),
    { x: 0, y: decisionTop },
    decision.id,
  );
  const backX = Math.min(leftLane(options, result), labelX - step);
  routeJumps(
    options,
    result,
    [{ start: { x: -half, y: middle }, from: decision.id, exit: "no" }],
    backX,
    { x: 0, y: 0 },
  );
  result.labels.push({ ...label, x: labelX });
  result.minX = Math.min(result.minX, backX);
  result.height = decisionTop + decision.height;
  result.exit = decision.id;
  result.exitBranch = "yes";
  const breaks = takeJumps(result, loopLine, "break");
  if (breaks.length) {
    const bottom = result.height;
    result.height += 2 * gap;
    result.lines.push(
      line(
        [
          { x: 0, y: bottom },
          { x: 0, y: result.height - gap },
        ],
        decision.id,
        undefined,
        "yes",
      ),
    );
    result.exit = undefined;
    delete result.exitBranch;
    connectBreaks(options, result, breaks, bodyBottom, {
      right: result.maxX + options.side,
      left: result.minX - options.side,
    });
  }
  return result;
}

export function forBox(
  context: LayoutContext,
  loop: ForStep,
  result: Box,
  body: Box,
  otherwise: Box,
): Box {
  const { options } = context;
  const { gap, side, step, exitGap } = options;
  const [header] = result.shapes;
  if (!header) throw new Error("нет шестиугольника цикла");
  const bottom = header.height;
  const middle = bottom / 2;
  const half = header.width / 2;
  const bodyTop = bottom + exitGap;
  const bodyBottom = bodyTop + body.height;
  place(result, body, 0, bodyTop);
  result.lines.push(axisLine(bottom, bodyTop, header.id, body.entry, "yes"));

  const noLabel = rightLabel(options, half, middle);
  const breaks = takeJumps(result, loop.line, "break");
  const lanes = breakLanes(options, result, breaks);
  const hasElse = hasContent(otherwise);
  const noX = Math.max(
    half + side,
    noLabel.x + labelWidth(options, "no") + step,
    body.shapeMaxX + side - otherwise.shapeMinX,
    body.maxX + step - otherwise.minX,
    lanes ? lanes.right + step - otherwise.minX : 0,
  );
  const noTop = body.jumps.length > 0 || otherwise.jumps.length > 0 ? bodyBottom + gap : bodyTop;
  const noBottom = hasElse ? noTop + otherwise.height : middle;
  const exitY = Math.max(bodyBottom, noBottom) + (lanes ? 3 : 2) * gap;
  const noStart = [
    { x: half, y: middle },
    { x: noX, y: middle },
  ];
  const noEnd = [
    { x: noX, y: exitY },
    { x: 0, y: exitY },
  ];
  if (hasElse) {
    place(result, otherwise, noX, noTop);
    result.lines.push(line([...noStart, { x: noX, y: noTop }], header.id, otherwise.entry, "no"));
    if (otherwise.fallsThrough)
      result.lines.push(line([{ x: noX, y: noBottom }, ...noEnd], otherwise.exit));
  } else {
    result.lines.push(line([...noStart, ...noEnd], header.id, undefined, "no"));
  }
  result.maxX = Math.max(result.maxX, noX);
  result.labels.push(downLabel(options, bottom, bodyTop), noLabel);

  const back: JumpSource[] = takeJumps(result, loop.line, "continue");
  if (body.fallsThrough) back.push({ start: { x: 0, y: bodyBottom }, from: body.exit });
  const backX = Math.min(
    leftLane(options, result),
    lanes?.left === undefined ? 0 : lanes.left - step,
  );
  routeJumps(options, result, back, backX, { x: -half, y: middle }, header.id);
  result.exit = undefined;
  result.height = exitY;
  result.fallsThrough = otherwise.fallsThrough;
  connectBreaks(options, result, breaks, bodyBottom, lanes);
  return result;
}
