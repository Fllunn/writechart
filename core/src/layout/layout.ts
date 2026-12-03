// Структура → чертёж: своя раскладка вложенными коробками (design, решения 3, 19 и 21).
import {
  arrowOnLeftOrUp,
  arrowsOf,
  type ArrowRule,
  type Drawing,
  type ExitLabel,
  type FlowLine,
  type Label,
  type Point,
  type Shape,
} from "../drawing.ts";
import type { ForStep, IfStep, Program, Step, TransferStep, WhileStep } from "../structure.ts";
import { joinText, type Text } from "../text.ts";
import { textWidth } from "./fonts/font-metrics.ts";
import { tinos } from "./fonts/tinos.ts";
import {
  columnWidths,
  decisionWidth,
  symbolRules,
  type SymbolKind,
  type SymbolRules,
} from "./symbol-geometry.ts";
import {
  blockHeight,
  blockWidth,
  decisionSize,
  symbolLines,
  type TextLine,
  type TextStyle,
} from "./symbols.ts";

export interface LayoutOptions {
  readonly style: TextStyle;
  readonly rules: SymbolRules;
  /** Вертикальный промежуток между фигурами, мм. */
  readonly gap: number;
  /** Отрезок от ромба вниз до следующей фигуры: на нём подпись «да», мм. */
  readonly exitGap: number;
  /** Боковая линия (ветка «нет», возврат, выход цикла) от края фигуры, мм. */
  readonly side: number;
  /** Шаг между соседними боковыми линиями, мм. */
  readonly step: number;
  /** Поле вокруг схемы, мм. */
  readonly margin: number;
  /** Толщина линий, мм. */
  readonly strokeWidth: number;
  /** Кегль подписей «да»/«нет» относительно основного. */
  readonly labelScale: number;
  readonly arrowRule: ArrowRule;
}

/** Кегль по умолчанию, мм: ряд шрифтов ЕСКД. Все размеры ниже — от него. */
const k = 3.5;

/** Значения по умолчанию (design, решения 19–21). */
export const defaultLayoutOptions: LayoutOptions = {
  style: { font: tinos, size: k, lineHeight: 1.25 * k, supScale: 0.7 },
  rules: symbolRules(k),
  gap: 1.4 * k,
  exitGap: 3.4 * k,
  side: 3 * k,
  step: 1.5 * k,
  margin: 1.5 * k,
  strokeWidth: k / 12,
  labelScale: 11 / 12,
  arrowRule: arrowOnLeftOrUp,
};

/** Линия без стрелок: стрелки ставит правило в конце раскладки. */
type DraftLine = Omit<FlowLine, "arrows">;

interface Jump {
  readonly kind: TransferStep["kind"];
  readonly targetLine: number;
  readonly start: Point;
  readonly from?: string;
  readonly exit?: ExitLabel;
}

type JumpSource = Pick<Jump, "start" | "from" | "exit">;

/** Стыки концов отрезков и Т-образные соединения в раскладке допустимы. */
function hasIntersections(lines: readonly DraftLine[]): boolean {
  const epsilon = 1e-6;
  const inside = (value: number, start: number, end: number) =>
    value > start + epsilon && value < end - epsilon;
  const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
    Math.min(aEnd, bEnd) - Math.max(aStart, bStart) > epsilon;
  const horizontal: { y: number; left: number; right: number }[] = [];
  const vertical: { x: number; top: number; bottom: number }[] = [];
  for (const { points } of lines) {
    for (const [i, a] of points.entries()) {
      const b = points[i + 1];
      if (!b) break;
      if (a.x === b.x)
        vertical.push({ x: a.x, top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) });
      else horizontal.push({ y: a.y, left: Math.min(a.x, b.x), right: Math.max(a.x, b.x) });
    }
  }
  return (
    horizontal.some(
      ({ y, left, right }, i) =>
        vertical.some((v) => inside(v.x, left, right) && inside(y, v.top, v.bottom)) ||
        horizontal.some(
          (h, j) => j > i && Math.abs(h.y - y) < epsilon && overlaps(left, right, h.left, h.right),
        ),
    ) ||
    vertical.some(({ x, top, bottom }, i) =>
      vertical.some(
        (v, j) => j > i && Math.abs(v.x - x) < epsilon && overlaps(top, bottom, v.top, v.bottom),
      ),
    )
  );
}

/**
 * Коробка конструкции. Координаты относительно оси входа (x = 0) и верха (y = 0);
 * выход — на той же оси внизу (y = height).
 */
interface Box {
  readonly shapes: Shape[];
  readonly lines: DraftLine[];
  readonly labels: Label[];
  jumps: Jump[];
  /** Края всего содержимого. */
  minX: number;
  maxX: number;
  /** Края фигур: от них боковые линии отходят на `side`, от линий — на `step`. */
  shapeMinX: number;
  shapeMaxX: number;
  height: number;
  fallsThrough: boolean;
  /** Фигура, верх которой — вход коробки. */
  entry?: string;
  /** Фигура, низ которой — выход коробки. */
  exit?: string;
  /** Подпись прямого выхода, который достраивает последовательность. */
  exitLabel?: ExitLabel;
}

const emptyBox = (): Box => ({
  shapes: [],
  lines: [],
  labels: [],
  jumps: [],
  minX: 0,
  maxX: 0,
  shapeMinX: 0,
  shapeMaxX: 0,
  height: 0,
  fallsThrough: true,
});

const boxAroundShape = (shape: Shape): Box => ({
  ...emptyBox(),
  shapes: [shape],
  minX: shape.x,
  maxX: -shape.x,
  shapeMinX: shape.x,
  shapeMaxX: -shape.x,
  height: shape.height,
  entry: shape.id,
  exit: shape.id,
});

const shift = (point: Point, dx: number, dy: number): Point => ({
  x: point.x + dx,
  y: point.y + dy,
});

/** Копирует содержимое `child` в `target` со сдвигом. */
function place(target: Box, child: Box, dx: number, dy: number): void {
  for (const s of child.shapes) target.shapes.push({ ...s, x: s.x + dx, y: s.y + dy });
  for (const line of child.lines) {
    target.lines.push({ ...line, points: line.points.map((p) => shift(p, dx, dy)) });
  }
  for (const label of child.labels)
    target.labels.push({ ...label, x: label.x + dx, y: label.y + dy });
  for (const jump of child.jumps) target.jumps.push({ ...jump, start: shift(jump.start, dx, dy) });
  target.minX = Math.min(target.minX, child.minX + dx);
  target.maxX = Math.max(target.maxX, child.maxX + dx);
  if (child.shapes.length > 0) {
    target.shapeMinX = Math.min(target.shapeMinX, child.shapeMinX + dx);
    target.shapeMaxX = Math.max(target.shapeMaxX, child.shapeMaxX + dx);
  }
}

const line = (points: Point[], from?: string, to?: string, exit?: ExitLabel): DraftLine => ({
  points,
  ...(from === undefined ? {} : { from }),
  ...(to === undefined ? {} : { to }),
  ...(exit === undefined ? {} : { exit }),
});

const unsupportedMark = "пока не поддерживается";

/** Простой шаг раскладки: один блок процесса или данных. */
type DecisionStep = IfStep | WhileStep;
type LoopStep = ForStep | WhileStep;
type BlockStep = Exclude<Step, DecisionStep | TransferStep> | (TransferStep & { kind: "return" });

const isBlock = (step: Step): step is BlockStep => {
  switch (step.kind) {
    case "if":
    case "while":
    case "break":
    case "continue":
      return false;
    case "return":
      return step.text.length > 0;
    default:
      return true;
  }
};

function blockKind(step: BlockStep): PendingBlock["kind"] {
  switch (step.kind) {
    case "input":
    case "output":
      return "data";
    case "for":
      return "preparation";
    case "predefined":
      return "predefined";
    default:
      return "process";
  }
}

function blockText(step: BlockStep): Text {
  switch (step.kind) {
    case "unsupported":
      return joinText(step.firstLine, [{ kind: "break" }], unsupportedMark);
    case "return":
      return joinText("Возврат ", step.text);
    default:
      return step.text;
  }
}

const hasContent = (box: Box) => box.height > 0 || !box.fallsThrough;

const canMoveBreak = (step: Step, loopLine: number): boolean => {
  if (step.kind !== "if" || step.else.length > 0) return false;
  const [first] = step.then;
  return first?.kind === "break" && first.targetLine === loopLine;
};

/** Шаги одной оси. Ветка «нет» начинает собственную ось справа. */
function* axisSteps(steps: readonly Step[]): Generator<Step> {
  for (const step of steps) {
    yield step;
    if (step.kind === "if") yield* axisSteps(step.then);
    if (step.kind === "while") {
      yield* axisSteps(step.conditionSteps ?? []);
      yield* axisSteps(step.body);
    }
    if (step.kind === "for") {
      yield* axisSteps(step.iterableSteps ?? []);
      yield* axisSteps(step.body);
    }
  }
}

function* allSteps(steps: readonly Step[]): Generator<Step> {
  for (const step of axisSteps(steps)) {
    yield step;
    if (step.kind === "if" || step.kind === "for") yield* allSteps(step.else);
  }
}

/** Блок, ещё не поставленный: размеры известны, ширина колонки — нет. */
interface PendingBlock {
  readonly kind: Exclude<SymbolKind, "decision">;
  readonly lines: readonly TextLine[];
  readonly height: number;
  readonly width: number;
  readonly extra: Pick<Shape, "dashed" | "role" | "sourceLine" | "axisId">;
}

interface AxisWidths {
  readonly id: number;
  readonly processAndTerminator: number;
  readonly data: number;
}

class Layout {
  #nextId = 1;
  #nextAxisId = 1;
  readonly #lines = new Map<Step, readonly TextLine[]>();
  readonly #blocks = new Map<BlockStep, PendingBlock>();
  readonly #starts: readonly PendingBlock[];
  readonly #end: PendingBlock;
  readonly options: LayoutOptions;
  /** Общая высота процессов, данных и терминаторов. */
  readonly blockHeight: number;
  readonly decisionHeight: number;

  constructor(options: LayoutOptions, program: Program) {
    this.options = options;
    const { style, rules } = options;
    const subprograms = program.subprograms ?? [];
    const startLines = [
      joinText("Начало"),
      ...subprograms.map((part) => joinText("Начало", [{ kind: "break" }], part.signature)),
    ].map((text) => symbolLines("terminator", text, style, rules));
    const endLines = symbolLines("terminator", joinText("Конец"), style, rules);
    let maxBlockHeight = Math.max(
      ...startLines.map((lines) => blockHeight(lines, style, rules)),
      blockHeight(endLines, style, rules),
    );
    let maxDecisionHeight = rules.decisionMinHeight;
    for (const { body } of [program, ...subprograms]) {
      for (const step of allSteps(body)) {
        if (isBlock(step)) {
          const lines = symbolLines(blockKind(step), blockText(step), style, rules);
          this.#lines.set(step, lines);
          maxBlockHeight = Math.max(maxBlockHeight, blockHeight(lines, style, rules));
        } else if (step.kind === "if" || step.kind === "while") {
          const lines = symbolLines("decision", step.condition, style, rules);
          this.#lines.set(step, lines);
          maxDecisionHeight = Math.max(maxDecisionHeight, decisionSize(lines, style, rules).height);
        }
      }
    }
    this.blockHeight = maxBlockHeight;
    this.decisionHeight = maxDecisionHeight;
    this.#starts = startLines.map((lines) => this.terminator(lines, "start"));
    this.#end = this.terminator(endLines, "end");
  }

  linesFor(step: Step): readonly TextLine[] {
    const lines = this.#lines.get(step);
    if (!lines) throw new Error("текст шага не подготовлен");
    return lines;
  }

  pending(step: BlockStep): PendingBlock {
    const cached = this.#blocks.get(step);
    if (cached) return cached;
    const { style, rules } = this.options;
    const kind = blockKind(step);
    const lines = this.linesFor(step);
    const block = {
      kind,
      lines,
      height: this.blockHeight,
      width: blockWidth(kind, lines, this.blockHeight, style, rules),
      extra: { dashed: step.kind === "unsupported", sourceLine: step.line },
    };
    this.#blocks.set(step, block);
    return block;
  }

  terminator(lines: readonly TextLine[], role: "start" | "end"): PendingBlock {
    const { style, rules } = this.options;
    return {
      kind: "terminator",
      lines,
      height: this.blockHeight,
      width: blockWidth("terminator", lines, this.blockHeight, style, rules),
      extra: { dashed: false, role },
    };
  }

  shapeBox(
    kind: SymbolKind,
    width: number,
    height: number,
    lines: readonly TextLine[],
    extra: PendingBlock["extra"],
  ): Box {
    const id = `b${this.#nextId++}`;
    const shape: Shape = {
      id,
      kind,
      x: -width / 2,
      y: 0,
      width,
      height,
      lines,
      ...extra,
    };
    return boxAroundShape(shape);
  }

  labelWidth(text: ExitLabel): number {
    const { style } = this.options;
    return textWidth(style.font, text, style.size * this.options.labelScale);
  }

  /** Подпись у нижнего выхода — справа от линии на середине отрезка `top`…`bottom`. */
  downLabel(top: number, bottom: number, text: ExitLabel = "да"): Label {
    const size = this.options.style.size * this.options.labelScale;
    return { x: 0.35 * size, y: (top + bottom) / 2 + 0.35 * size, text };
  }

  /** Подпись у правого выхода — над линией сразу за углом ромба. */
  rightLabel(cornerX: number, lineY: number, text: ExitLabel = "нет"): Label {
    const size = this.options.style.size * this.options.labelScale;
    return { x: cornerX + 0.35 * size, y: lineY - 0.4 * size, text };
  }

  sequence(boxes: readonly Box[]): Box {
    const result = emptyBox();
    result.entry = boxes[0]?.entry;
    for (const [index, box] of boxes.entries()) {
      const bareJump = box.height === 0 && box.jumps[0];
      if (bareJump) {
        result.jumps.push({ ...bareJump, from: result.exit, start: { x: 0, y: result.height } });
      } else {
        const exitLabel = boxes[index - 1]?.exitLabel;
        const top =
          result.height + (exitLabel ? this.options.exitGap : index > 0 ? this.options.gap : 0);
        if (index > 0) {
          result.lines.push(
            line(
              [
                { x: 0, y: result.height },
                { x: 0, y: top },
              ],
              result.exit,
              box.entry,
              exitLabel,
            ),
          );
          if (exitLabel) result.labels.push(this.downLabel(result.height, top, exitLabel));
        }
        place(result, box, 0, top);
        result.height = top + box.height;
      }
      result.exit = box.exit;
      result.fallsThrough = box.fallsThrough;
      if (!result.fallsThrough) break;
    }
    return result;
  }

  takeJumps(box: Box, targetLine: number, kind: Jump["kind"]): Jump[] {
    const matches = (jump: Jump) => jump.targetLine === targetLine && jump.kind === kind;
    const jumps = box.jumps.filter(matches);
    box.jumps = box.jumps.filter((jump) => !matches(jump));
    return jumps;
  }

  /** Все переходы к одной цели входят в общую боковую линию. */
  routeJumps(box: Box, starts: readonly JumpSource[], lane: number, target: Point, to?: string) {
    const leads = starts
      .map(({ start, from, exit }) => ({
        start,
        from,
        exit,
        turn: { x: lane, y: exit ? start.y : start.y + this.options.gap / 2 },
      }))
      .sort((a, b) => Math.abs(b.turn.y - target.y) - Math.abs(a.turn.y - target.y));
    for (const [index, { start, from, exit, turn }] of leads.entries()) {
      const points = exit ? [start, turn] : [start, { x: start.x, y: turn.y }, turn];
      if (index === 0) {
        if (turn.y !== target.y) points.push({ x: lane, y: target.y });
        if (lane !== target.x) points.push(target);
      }
      box.lines.push(line(points, from, index === 0 ? to : undefined, exit));
    }
    if (leads.length > 0) {
      box.minX = Math.min(box.minX, lane);
      box.maxX = Math.max(box.maxX, lane);
    }
  }

  leftLane(box: Box): number {
    return Math.min(box.shapeMinX - this.options.side, box.minX - this.options.step);
  }

  rightLane(box: Box): number {
    return Math.max(box.shapeMaxX + this.options.side, box.maxX + this.options.step);
  }

  connectBreaks(box: Box, breaks: readonly Jump[], bodyBottom: number, innerLane?: number): void {
    if (breaks.length === 0) return;
    if (innerLane !== undefined) {
      const y = box.height - this.options.gap;
      this.routeJumps(box, breaks, innerLane, { x: 0, y });
      box.lines.push(
        line([
          { x: 0, y },
          { x: 0, y: box.height },
        ]),
      );
      box.fallsThrough = true;
      return;
    }
    const [direct] = breaks;
    if (breaks.length === 1 && direct?.start.x === 0 && direct.start.y === bodyBottom) {
      box.lines.push(line([direct.start, { x: 0, y: box.height }], direct.from));
      box.fallsThrough = true;
      return;
    }
    const y = box.height + this.options.gap;
    if (box.fallsThrough) {
      box.lines.push(
        line(
          [
            { x: 0, y: box.height },
            { x: 0, y },
          ],
          box.exit,
        ),
      );
    }
    this.routeJumps(box, breaks, this.rightLane(box), { x: 0, y });
    box.height = y;
    box.fallsThrough = true;
    box.exit = undefined;
  }

  axisWidths(steps: readonly Step[], terminals: readonly PendingBlock[] = []): AxisWidths {
    let processAndTerminatorWidth = Math.max(0, ...terminals.map((block) => block.width));
    let dataWidth = 0;
    let hasData = false;
    for (const step of axisSteps(steps)) {
      if (!isBlock(step)) continue;
      const block = this.pending(step);
      if (block.kind === "data") {
        hasData = true;
        dataWidth = Math.max(dataWidth, block.width);
      } else {
        processAndTerminatorWidth = Math.max(processAndTerminatorWidth, block.width);
      }
    }
    return {
      id: this.#nextAxisId++,
      ...columnWidths(dataWidth, processAndTerminatorWidth, hasData),
    };
  }

  /** Ветки «да» и тела циклов используют размеры той же вертикальной оси. */
  column(steps: readonly Step[], widths: AxisWidths, before: readonly PendingBlock[] = []): Box {
    return this.sequence([
      ...before.map((block) => this.block(block, widths)),
      ...steps.map((step) => this.stepBox(step, widths)),
    ]);
  }

  block(block: PendingBlock, widths: AxisWidths): Box {
    return this.shapeBox(
      block.kind,
      block.kind === "data" ? widths.data : widths.processAndTerminator,
      block.height,
      block.lines,
      { ...block.extra, axisId: widths.id },
    );
  }

  stepBox(step: Step, widths: AxisWidths): Box {
    switch (step.kind) {
      case "if":
        return this.ifBox(
          step,
          this.column(step.then, widths),
          this.column(step.else, this.axisWidths(step.else)),
        );
      case "while":
        return this.loopBox(step, widths);
      case "for": {
        const loop = this.loopBox(step, widths);
        return step.iterableSteps?.length
          ? this.sequence([this.column(step.iterableSteps, widths), loop])
          : loop;
      }
      case "return":
      case "break":
      case "continue": {
        const box = isBlock(step) ? this.block(this.pending(step), widths) : emptyBox();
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
        return this.block(this.pending(step), widths);
    }
  }

  decision(step: DecisionStep): Box {
    return this.shapeBox(
      "decision",
      decisionWidth(this.decisionHeight),
      this.decisionHeight,
      this.linesFor(step),
      { dashed: false, sourceLine: step.line },
    );
  }

  loopBox(loop: LoopStep, widths: AxisWidths): Box {
    const preparation = loop.kind === "for" ? this.block(this.pending(loop), widths) : undefined;
    const steps = loop.body.map((step) => ({
      box: this.stepBox(step, widths),
      movable: canMoveBreak(step, loop.line),
    }));
    const other =
      loop.kind === "for"
        ? this.column(loop.else, this.axisWidths(loop.else))
        : this.column(loop.conditionSteps ?? [], widths);
    const header = preparation ?? (loop.kind === "while" ? this.decision(loop) : undefined);
    const shape = header?.shapes[0];
    if (!shape) throw new Error("нет заголовка цикла");
    const build = (body: Box) =>
      loop.kind === "for"
        ? this.forBox(loop, boxAroundShape(shape), body, other)
        : this.whileBox(loop, boxAroundShape(shape), body, other);
    const normal = build(this.sequence(steps.map(({ box }) => box)));
    if (!steps.some(({ movable }) => movable) || !hasIntersections(normal.lines)) return normal;

    // Используем уже построенные коробки, включая вложенные циклы.
    const withSideBreaks = (compact: boolean) =>
      build(
        this.sequence(
          steps.map(({ box, movable }, i) =>
            movable
              ? this.sideBreakIf(box, loop.line, compact && steps[i + 1]?.box.entry !== undefined)
              : box,
          ),
        ),
      );
    const compact = withSideBreaks(true);
    if (!hasIntersections(compact.lines)) return compact;
    const alternative = withSideBreaks(false);
    return hasIntersections(alternative.lines) ? normal : alternative;
  }

  sideBreakIf(original: Box, targetLine: number, direct: boolean): Box {
    const [decision] = original.shapes;
    if (!decision) throw new Error("нет ромба");
    const result = boxAroundShape(decision);
    const bottom = decision.height;
    const corner = { x: decision.width / 2, y: bottom / 2 };
    const label = this.rightLabel(corner.x, corner.y, "да");
    result.maxX = Math.max(result.maxX, label.x + this.labelWidth(label.text));
    result.jumps.push({ kind: "break", targetLine, start: corner, from: decision.id, exit: "да" });
    if (direct) {
      result.exitLabel = "нет";
      result.labels.push(label);
      return result;
    }
    result.exit = undefined;
    result.height = bottom + this.options.exitGap;
    result.labels.push(this.downLabel(bottom, result.height, "нет"), label);
    result.lines.push(
      line(
        [
          { x: 0, y: bottom },
          { x: 0, y: result.height },
        ],
        decision.id,
        undefined,
        "нет",
      ),
    );
    return result;
  }

  ifBox(stepAtDecision: IfStep, yes: Box, no: Box): Box {
    const { gap, side, step } = this.options;
    const result = this.decision(stepAtDecision);
    const decision = result.shapes[0];
    if (!decision) throw new Error("нет ромба");
    const half = decision.width / 2;
    const middle = decision.height / 2;
    const branchTop = decision.height + this.options.exitGap;
    const hasYes = hasContent(yes);
    const hasNo = hasContent(no);
    result.exit = undefined;
    result.fallsThrough = yes.fallsThrough || no.fallsThrough;

    // Ветка «да».
    let yesBottom = decision.height;
    if (hasYes) {
      result.lines.push(
        line(
          [
            { x: 0, y: decision.height },
            { x: 0, y: branchTop },
          ],
          decision.id,
          yes.entry,
          "да",
        ),
      );
      place(result, yes, 0, branchTop);
      yesBottom = branchTop + yes.height;
    }

    // Ось ветки «нет»: фигуры — на `side` правее фигур ветки «да», линии — на `step` правее линий.
    const noLabel = this.rightLabel(half, middle);
    const noAxis = Math.max(
      half + side,
      noLabel.x + this.labelWidth("нет") + step,
      (hasYes ? yes.shapeMaxX : 0) + side - (hasNo ? no.shapeMinX : 0),
      (hasYes ? yes.maxX : 0) + step - (hasNo ? no.minX : 0),
    );
    let noBottom = middle;
    if (hasNo) {
      // Боковой переход не должен пересекать фигуры соседней ветки.
      const noTop =
        hasYes && (yes.jumps.length > 0 || no.jumps.length > 0) ? yesBottom + gap : branchTop;
      result.lines.push(
        line(
          [
            { x: half, y: middle },
            { x: noAxis, y: middle },
            { x: noAxis, y: noTop },
          ],
          decision.id,
          no.entry,
          "нет",
        ),
      );
      place(result, no, noAxis, noTop);
      noBottom = noTop + no.height;
    }

    const merge = Math.max(yesBottom, noBottom) + gap;
    result.labels.push(this.downLabel(decision.height, hasYes ? branchTop : merge), noLabel);
    if (yes.fallsThrough)
      result.lines.push(
        hasYes
          ? line(
              [
                { x: 0, y: yesBottom },
                { x: 0, y: merge },
              ],
              yes.exit,
            )
          : line(
              [
                { x: 0, y: decision.height },
                { x: 0, y: merge },
              ],
              decision.id,
              undefined,
              "да",
            ),
      );
    if (no.fallsThrough)
      result.lines.push(
        hasNo
          ? line(
              [
                { x: noAxis, y: noBottom },
                { x: noAxis, y: merge },
                { x: 0, y: merge },
              ],
              no.exit,
            )
          : line(
              [
                { x: half, y: middle },
                { x: noAxis, y: middle },
                { x: noAxis, y: merge },
                { x: 0, y: merge },
              ],
              decision.id,
              undefined,
              "нет",
            ),
      );
    result.maxX = Math.max(result.maxX, noAxis, noLabel.x + this.labelWidth("нет"));
    result.height = merge;
    return result;
  }

  whileBox(stepAtDecision: WhileStep, symbol: Box, body: Box, checks: Box): Box {
    const { gap, side, step } = this.options;
    const decision = symbol.shapes[0];
    if (!decision) throw new Error("нет ромба");
    const half = decision.width / 2;
    const hasChecks = checks.height > 0;
    const top = hasChecks ? gap + checks.height + gap : gap;
    const middle = top + decision.height / 2;
    const bottomOfDecision = top + decision.height;
    const hasBody = hasContent(body);

    const result = emptyBox();
    // Возврат входит над первым вычислением условия или над ромбом.
    result.lines.push(
      line(
        [
          { x: 0, y: 0 },
          { x: 0, y: gap },
        ],
        undefined,
        hasChecks ? checks.entry : decision.id,
      ),
    );
    if (hasChecks) {
      place(result, checks, 0, gap);
      result.lines.push(
        line(
          [
            { x: 0, y: gap + checks.height },
            { x: 0, y: top },
          ],
          checks.exit,
          decision.id,
        ),
      );
    }
    place(result, symbol, 0, top);

    let bodyBottom = bottomOfDecision;
    if (hasBody) {
      const bodyTop = bottomOfDecision + this.options.exitGap;
      result.lines.push(
        line(
          [
            { x: 0, y: bottomOfDecision },
            { x: 0, y: bodyTop },
          ],
          decision.id,
          body.entry,
          "да",
        ),
      );
      place(result, body, 0, bodyTop);
      bodyBottom = bodyTop + body.height;
    }

    // Возврат: вниз, влево (на `side` от фигур и на `step` от линий), вверх, вправо в линию над ромбом.
    const backY = bodyBottom + gap;
    const backX = Math.min(
      Math.min(body.shapeMinX, checks.shapeMinX, -half) - side,
      Math.min(body.minX, checks.minX) - step,
    );
    const continues = this.takeJumps(result, stepAtDecision.line, "continue");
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
          hasBody ? undefined : "да",
        ),
      );
      for (const { start, from } of continues) {
        const y = start.y + gap / 2;
        result.lines.push(line([start, { x: start.x, y }, { x: backX, y }], from));
      }
    } else {
      this.routeJumps(result, continues, backX, { x: 0, y: 0 });
    }

    // Выход «нет»: вправо правее тела, вниз ниже возврата, влево в линию под циклом.
    const breaks = this.takeJumps(result, stepAtDecision.line, "break");
    const innerLane = breaks.some((jump) => jump.exit) ? this.rightLane(result) : undefined;
    const noLabel = this.rightLabel(half, middle);
    const exitY = backY + (innerLane === undefined ? gap : 2 * gap);
    const noX = Math.max(
      Math.max(hasBody ? body.shapeMaxX : 0, half) + side,
      noLabel.x + this.labelWidth("нет") + step,
      (hasBody ? body.maxX : 0) + step,
      innerLane === undefined ? 0 : innerLane + step,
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
        "нет",
      ),
    );
    result.labels.push(
      this.downLabel(bottomOfDecision, hasBody ? bottomOfDecision + this.options.exitGap : backY),
      noLabel,
    );

    if (body.fallsThrough) result.minX = Math.min(result.minX, backX);
    result.maxX = Math.max(result.maxX, noX);
    result.height = exitY;
    this.connectBreaks(result, breaks, bodyBottom, innerLane);
    return result;
  }

  forBox(loop: ForStep, result: Box, body: Box, otherwise: Box): Box {
    const { gap, side, step, exitGap } = this.options;
    const [header] = result.shapes;
    if (!header) throw new Error("нет шестиугольника цикла");
    const bottom = header.height;
    const middle = bottom / 2;
    const half = header.width / 2;
    const bodyTop = bottom + exitGap;
    const bodyBottom = bodyTop + body.height;
    place(result, body, 0, bodyTop);
    result.lines.push(
      line(
        [
          { x: 0, y: bottom },
          { x: 0, y: bodyTop },
        ],
        header.id,
        body.entry,
        "да",
      ),
    );

    const noLabel = this.rightLabel(half, middle);
    const breaks = this.takeJumps(result, loop.line, "break");
    const innerLane = breaks.some((jump) => jump.exit) ? this.rightLane(result) : undefined;
    const hasElse = hasContent(otherwise);
    const noX = Math.max(
      half + side,
      noLabel.x + this.labelWidth("нет") + step,
      body.shapeMaxX + side - otherwise.shapeMinX,
      body.maxX + step - otherwise.minX,
      innerLane === undefined ? 0 : innerLane + step - otherwise.minX,
    );
    const noTop = body.jumps.length > 0 || otherwise.jumps.length > 0 ? bodyBottom + gap : bodyTop;
    const noBottom = hasElse ? noTop + otherwise.height : middle;
    const exitY = Math.max(bodyBottom, noBottom) + (innerLane === undefined ? 2 : 3) * gap;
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
      result.lines.push(
        line([...noStart, { x: noX, y: noTop }], header.id, otherwise.entry, "нет"),
      );
      if (otherwise.fallsThrough)
        result.lines.push(line([{ x: noX, y: noBottom }, ...noEnd], otherwise.exit));
    } else {
      result.lines.push(line([...noStart, ...noEnd], header.id, undefined, "нет"));
    }
    result.maxX = Math.max(result.maxX, noX);
    result.labels.push(this.downLabel(bottom, bodyTop), noLabel);

    const back: JumpSource[] = this.takeJumps(result, loop.line, "continue");
    if (body.fallsThrough) back.push({ start: { x: 0, y: bodyBottom }, from: body.exit });
    this.routeJumps(result, back, this.leftLane(result), { x: -half, y: middle }, header.id);
    result.exit = undefined;
    result.height = exitY;
    result.fallsThrough = otherwise.fallsThrough;
    this.connectBreaks(result, breaks, bodyBottom, innerLane);
    return result;
  }

  programPart(body: readonly Step[], start: PendingBlock, targetLine?: number): Box {
    const widths = this.axisWidths(body, [start, this.#end]);
    const result = this.column(body, widths, [start]);
    const end = this.block(this.#end, widths);
    const endTop = result.height + this.options.gap;
    const returns = targetLine === undefined ? [] : this.takeJumps(result, targetLine, "return");
    const direct = returns[0];
    if (
      result.fallsThrough ||
      (returns.length === 1 && direct?.start.x === 0 && direct.start.y === result.height)
    ) {
      result.lines.push(
        line(
          [
            { x: 0, y: result.height },
            { x: 0, y: endTop },
          ],
          result.fallsThrough ? result.exit : direct?.from,
          end.entry,
        ),
      );
      if (!result.fallsThrough) returns.pop();
    } else {
      result.lines.push(
        line(
          [
            { x: 0, y: endTop - this.options.gap / 2 },
            { x: 0, y: endTop },
          ],
          undefined,
          end.entry,
        ),
      );
    }
    this.routeJumps(result, returns, this.leftLane(result), {
      x: 0,
      y: endTop - this.options.gap / 2,
    });
    place(result, end, 0, endTop);
    result.height = endTop + end.height;
    return result;
  }

  program(program: Program): Drawing {
    const { margin, arrowRule, style, rules, strokeWidth, labelScale } = this.options;
    const moved = emptyBox();
    let top = margin;
    let width = 0;
    for (const [index, part] of [program, ...(program.subprograms ?? [])].entries()) {
      const start = this.#starts[index];
      if (!start) throw new Error("нет терминатора начала");
      const box = this.programPart(part.body, start, "line" in part ? part.line : undefined);
      place(moved, box, margin - box.minX, top);
      top += box.height + 2 * margin;
      width = Math.max(width, box.maxX - box.minX + 2 * margin);
    }
    return {
      width,
      height: top - margin,
      shapes: moved.shapes,
      lines: moved.lines.map((draft) => ({ ...draft, arrows: arrowsOf(draft.points, arrowRule) })),
      labels: moved.labels,
      style,
      rules,
      strokeWidth,
      labelScale,
    };
  }
}

/** Чертёж программы. Одинаковая структура даёт одинаковый чертёж. */
export function layout(program: Program, options: Partial<LayoutOptions> = {}): Drawing {
  const scale = (options.style?.size ?? k) / k;
  return new Layout(
    {
      ...defaultLayoutOptions,
      gap: defaultLayoutOptions.gap * scale,
      exitGap: defaultLayoutOptions.exitGap * scale,
      ...options,
    },
    program,
  ).program(program);
}
