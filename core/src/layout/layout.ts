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
import { segmentThroughShape } from "../gost/gost-check.ts";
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
type Side = "left" | "right";

interface IfPlacement {
  readonly down: ExitLabel;
  readonly side: Side;
}

interface BreakLanes {
  readonly left?: number;
  readonly right: number;
}

const defaultIfPlacement: IfPlacement = { down: "да", side: "right" };

interface Jump {
  readonly kind: TransferStep["kind"];
  readonly targetLine: number;
  readonly start: Point;
  readonly from?: string;
  readonly exit?: ExitLabel;
  readonly side?: Side;
}

type JumpSource = Pick<Jump, "start" | "from" | "exit">;

/** Стыки концов отрезков и Т-образные соединения в раскладке допустимы. */
function intersectionCount(lines: readonly DraftLine[]): number {
  const epsilon = 1e-6;
  const inside = (value: number, start: number, end: number) =>
    value > start + epsilon && value < end - epsilon;
  const axisKey = (n: number) => Math.round(n / epsilon);
  type Span = { readonly axis: number; readonly start: number; readonly end: number };
  const horizontal: Span[] = [];
  const vertical: Span[] = [];
  for (const { points } of lines) {
    for (const [i, a] of points.entries()) {
      const b = points[i + 1];
      if (!b) break;
      if (a.x === b.x) {
        vertical.push({ axis: a.x, start: Math.min(a.y, b.y), end: Math.max(a.y, b.y) });
      } else {
        horizontal.push({ axis: a.y, start: Math.min(a.x, b.x), end: Math.max(a.x, b.x) });
      }
    }
  }

  const overlapping = (spans: Span[]) => {
    spans.sort((a, b) => axisKey(a.axis) - axisKey(b.axis) || a.start - b.start);
    let count = 0;
    for (const [i, a] of spans.entries()) {
      for (let j = i + 1; j < spans.length; j++) {
        const b = spans[j];
        if (!b || axisKey(b.axis) !== axisKey(a.axis) || b.start >= a.end - epsilon) break;
        if (b.end > b.start + epsilon) count++;
      }
    }
    return count;
  };

  let count = overlapping(horizontal) + overlapping(vertical);
  for (const h of horizontal) {
    // Берём только вертикальные отрезки внутри горизонтального диапазона.
    let first = 0;
    let last = vertical.length;
    while (first < last) {
      const middle = Math.floor((first + last) / 2);
      if (axisKey(vertical[middle]?.axis ?? Infinity) <= axisKey(h.start + epsilon))
        first = middle + 1;
      else last = middle;
    }
    for (let i = first; i < vertical.length; i++) {
      const v = vertical[i];
      if (!v || axisKey(v.axis) >= axisKey(h.end - epsilon)) break;
      if (inside(v.axis, h.start, h.end) && inside(h.axis, v.start, v.end)) count++;
    }
  }
  return count;
}

function hitsShape(box: Box): boolean {
  return box.lines.some(({ points }) =>
    points.some((point, i) => {
      const next = points[i + 1];
      if (!next) return false;
      const segment: [Point, Point] = [point, next];
      return box.shapes.some((shape) => segmentThroughShape(segment, shape));
    }),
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

/** Шаги одной оси. Боковая ветка начинает собственную ось. */
function* axisSteps(
  steps: readonly Step[],
  placements?: ReadonlyMap<IfStep, IfPlacement>,
): Generator<Step> {
  for (const step of steps) {
    yield step;
    if (step.kind === "if")
      yield* axisSteps(placements?.get(step)?.down === "нет" ? step.else : step.then, placements);
    if (step.kind === "while") {
      yield* axisSteps(step.conditionSteps ?? [], placements);
      yield* axisSteps(step.body, placements);
    }
    if (step.kind === "for") {
      yield* axisSteps(step.iterableSteps ?? [], placements);
      yield* axisSteps(step.body, placements);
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
  readonly #placements = new Map<IfStep, IfPlacement>();
  readonly #preferredDown = new Map<IfStep, ExitLabel>();
  readonly #leftReturn = new Set<IfStep>();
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
        const exitLabel = box.entry === undefined ? undefined : boxes[index - 1]?.exitLabel;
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
      if (box.exitLabel && boxes[index + 1]?.entry === undefined) {
        const bottom = result.height + this.options.exitGap;
        result.lines.push(
          line(
            [
              { x: 0, y: result.height },
              { x: 0, y: bottom },
            ],
            result.exit,
            undefined,
            box.exitLabel,
          ),
        );
        result.labels.push(this.downLabel(result.height, bottom, box.exitLabel));
        result.height = bottom;
        result.exit = undefined;
      }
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

  breakLanes(box: Box, breaks: readonly Jump[]): BreakLanes | undefined {
    if (!breaks.some((jump) => jump.side)) return undefined;
    return {
      right: this.rightLane(box),
      left: breaks.some((jump) => jump.side === "left") ? this.leftLane(box) : undefined,
    };
  }

  connectBreaks(box: Box, breaks: readonly Jump[], bodyBottom: number, lanes?: BreakLanes): void {
    if (breaks.length === 0) return;
    if (lanes) {
      const y = box.height - this.options.gap;
      const target = { x: 0, y };
      this.routeJumps(
        box,
        breaks.filter((jump) => jump.side !== "left"),
        lanes.right,
        target,
      );
      if (lanes.left !== undefined) {
        this.routeJumps(
          box,
          breaks.filter((jump) => jump.side === "left"),
          lanes.left,
          target,
        );
      }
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
    for (const step of axisSteps(steps, this.#placements)) {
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

  /** Нижние ветки и тела циклов используют размеры той же вертикальной оси. */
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
      case "if": {
        const placement = this.#placements.get(step);
        const swapped = placement?.down === "нет";
        const downSteps = swapped ? step.else : step.then;
        const sideSteps = swapped ? step.then : step.else;
        const down = this.column(downSteps, widths);
        const aside = this.column(sideSteps, this.axisWidths(sideSteps));
        if (!placement && down.fallsThrough !== aside.fallsThrough) {
          this.#preferredDown.set(step, down.fallsThrough ? "да" : "нет");
          const abrupt = down.fallsThrough ? aside : down;
          if (abrupt.height === 0 && abrupt.jumps[0]?.kind === "continue") {
            this.#leftReturn.add(step);
          }
        }
        return this.ifBox(step, down, aside, placement);
      }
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
    if (loop.kind === "for") {
      return this.forBox(
        loop,
        this.block(this.pending(loop), widths),
        this.column(loop.body, widths),
        this.column(loop.else, this.axisWidths(loop.else)),
      );
    }
    const body = this.column(loop.body, widths);
    const checks = this.column(loop.conditionSteps ?? [], widths);
    return this.whileBox(loop, this.decision(loop), body, checks);
  }

  ifBox(stepAtDecision: IfStep, down: Box, aside: Box, placement?: IfPlacement): Box {
    const { gap, side, step, exitGap } = this.options;
    const { down: downExit, side: lateral } = placement ?? defaultIfPlacement;
    const sideExit = downExit === "да" ? "нет" : "да";
    const sign = lateral === "left" ? -1 : 1;
    const result = this.decision(stepAtDecision);
    const [decision] = result.shapes;
    if (!decision) throw new Error("нет ромба");
    const half = decision.width / 2;
    const middle = decision.height / 2;
    const bottom = decision.height;
    const corner = { x: sign * half, y: middle };
    const branchTop = bottom + exitGap;
    const rightLabel = this.rightLabel(half, middle, sideExit);
    const labelWidth = this.labelWidth(sideExit);
    const label = sign > 0 ? rightLabel : { ...rightLabel, x: -rightLabel.x - labelWidth };
    const hasDown = hasContent(down);
    const hasAside = hasContent(aside);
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
      result.lines.push(
        line(
          [
            { x: 0, y: bottom },
            { x: 0, y: branchTop },
          ],
          decision.id,
          down.entry,
          downExit,
        ),
      );
      place(result, down, 0, branchTop);
      downBottom = branchTop + down.height;
    }

    const axis = bare
      ? corner.x
      : sign *
        Math.max(
          half + side,
          rightLabel.x + labelWidth + step,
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
    result.maxX = Math.max(result.maxX, axis, label.x + labelWidth);
    if (compactAside) {
      result.exit = decision.id;
      result.exitLabel = downExit;
      result.labels.push(label);
      return result;
    }

    const merge = Math.max(downBottom, sideBottom) + gap;
    result.labels.push(this.downLabel(bottom, hasDown ? branchTop : merge, downExit), label);
    if (down.fallsThrough) {
      result.lines.push(
        hasDown
          ? line(
              [
                { x: 0, y: downBottom },
                { x: 0, y: merge },
              ],
              down.exit,
            )
          : line(
              [
                { x: 0, y: bottom },
                { x: 0, y: merge },
              ],
              decision.id,
              undefined,
              downExit,
            ),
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
    const breaks = this.takeJumps(result, stepAtDecision.line, "break");
    const lanes = this.breakLanes(result, breaks);
    const backY = bodyBottom + gap;
    const backX = Math.min(
      Math.min(body.shapeMinX, checks.shapeMinX, -half) - side,
      Math.min(body.minX, checks.minX) - step,
      lanes?.left === undefined ? 0 : lanes.left - step,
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
      for (const { start, from, exit } of continues) {
        const y = exit ? start.y : start.y + gap / 2;
        const lane = { x: backX, y };
        result.lines.push(
          line(exit ? [start, lane] : [start, { x: start.x, y }, lane], from, undefined, exit),
        );
      }
    } else {
      this.routeJumps(result, continues, backX, { x: 0, y: 0 });
    }

    // Выход «нет»: вправо правее тела, вниз ниже возврата, влево в линию под циклом.
    const noLabel = this.rightLabel(half, middle);
    const exitY = backY + (lanes ? 2 * gap : gap);
    const noX = Math.max(
      Math.max(hasBody ? body.shapeMaxX : 0, half) + side,
      noLabel.x + this.labelWidth("нет") + step,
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
    this.connectBreaks(result, breaks, bodyBottom, lanes);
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
    const lanes = this.breakLanes(result, breaks);
    const hasElse = hasContent(otherwise);
    const noX = Math.max(
      half + side,
      noLabel.x + this.labelWidth("нет") + step,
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
    const backX = Math.min(
      this.leftLane(result),
      lanes?.left === undefined ? 0 : lanes.left - step,
    );
    this.routeJumps(result, back, backX, { x: -half, y: middle }, header.id);
    result.exit = undefined;
    result.height = exitY;
    result.fallsThrough = otherwise.fallsThrough;
    this.connectBreaks(result, breaks, bodyBottom, lanes);
    return result;
  }

  buildProgramPart(body: readonly Step[], start: PendingBlock, targetLine?: number): Box {
    const widths = this.axisWidths(body, [start, this.#end]);
    const result = this.column(body, widths, [start]);
    const end = this.block(this.#end, widths);
    const { gap } = this.options;
    const returns = targetLine === undefined ? [] : this.takeJumps(result, targetLine, "return");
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
    result.lines.push(
      line(
        [
          { x: 0, y: startY },
          { x: 0, y: endTop },
        ],
        direct?.from ?? result.exit,
        end.entry,
      ),
    );
    this.routeJumps(
      result,
      returns.filter((jump) => jump.side !== "right"),
      this.leftLane(result),
      target,
    );
    this.routeJumps(
      result,
      returns.filter((jump) => jump.side === "right"),
      this.rightLane(result),
      target,
    );
    place(result, end, 0, endTop);
    result.height = endTop + end.height;
    return result;
  }

  programPart(body: readonly Step[], start: PendingBlock, targetLine?: number): Box {
    const firstId = this.#nextId;
    const firstAxis = this.#nextAxisId;
    this.#placements.clear();
    this.#preferredDown.clear();
    this.#leftReturn.clear();
    const baseline = this.buildProgramPart(body, start, targetLine);
    const decisions = new Set([...allSteps(body)].filter((step) => step.kind === "if"));
    if (decisions.size === 0) return baseline;

    const assess = (box: Box) => ({
      box,
      intersections: intersectionCount(box.lines),
      turns: box.lines.reduce((sum, line) => sum + Math.max(0, line.points.length - 2), 0),
      nextId: this.#nextId,
      nextAxis: this.#nextAxisId,
    });
    let best = assess(baseline);
    const preferredDown = new Map(this.#preferredDown);
    const rebuild = () => {
      this.#nextId = firstId;
      this.#nextAxisId = firstAxis;
      return assess(this.buildProgramPart(body, start, targetLine));
    };
    if (preferredDown.size > 0) {
      for (const [decision, down] of preferredDown) {
        // Прямая линия continue к левому возврату из правой вершины прошла бы через ромб.
        this.#placements.set(decision, {
          down,
          side: this.#leftReturn.has(decision) ? "left" : "right",
        });
      }
      const combined = rebuild();
      if (
        combined.intersections <= best.intersections &&
        combined.turns <= best.turns &&
        !hitsShape(combined.box)
      ) {
        if (combined.intersections === 0) return combined.box;
        best = combined;
      } else {
        this.#placements.clear();
      }
    }
    // Маршруты переходов известны после построения всей схемы или подпрограммы.
    for (const decision of decisions) {
      const preferred = preferredDown.get(decision);
      if (preferred === undefined && best.intersections === 0) continue;
      const previous = best;
      let chosen = this.#placements.get(decision);
      if (chosen && chosen.down === preferred && best.intersections === 0) continue;
      const trial = (placement: IfPlacement) => {
        this.#placements.set(decision, placement);
        const candidate = rebuild();
        return candidate.intersections <= previous.intersections && !hitsShape(candidate.box)
          ? candidate
          : undefined;
      };
      const consider = (candidate: ReturnType<typeof trial>, placement: IfPlacement) => {
        if (!candidate) return;
        const prefersCandidate = placement.down === preferred;
        const prefersCurrent = (chosen?.down ?? "да") === preferred;
        if (
          candidate.intersections < best.intersections ||
          (candidate.intersections === best.intersections &&
            ((prefersCandidate && !prefersCurrent) ||
              (prefersCandidate === prefersCurrent && candidate.turns < best.turns)))
        ) {
          best = candidate;
          chosen = placement;
        }
      };
      const firstDown = preferred ?? "да";
      const downOptions: readonly ExitLabel[] =
        best.intersections > 0 ? [firstDown, firstDown === "да" ? "нет" : "да"] : [firstDown];
      for (const down of downOptions) {
        const right: IfPlacement = { down, side: "right" };
        const candidate = trial(right);
        consider(candidate, right);
        if (!candidate || candidate.intersections > 0) {
          const left: IfPlacement = { down, side: "left" };
          const mirrored = trial(left);
          if (mirrored && (!candidate || mirrored.intersections < candidate.intersections)) {
            consider(mirrored, left);
          }
        }
      }
      if (chosen) this.#placements.set(decision, chosen);
      else this.#placements.delete(decision);
    }
    this.#nextId = best.nextId;
    this.#nextAxisId = best.nextAxis;
    return best.box;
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
