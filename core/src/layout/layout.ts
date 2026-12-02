// Структура → чертёж: своя раскладка вложенными коробками (design, решения 3, 19 и 21).
import {
  arrowOnLeftOrUp,
  arrowsOf,
  type ArrowRule,
  type Drawing,
  type ExitLabel,
  type FlowLine,
  type Junction,
  type JunctionRef,
  type Label,
  type Point,
  type Shape,
  type StepBranch,
} from "../drawing.ts";
import type { Program, Step } from "../structure.ts";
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
type BoxEndpoint = string | JunctionRef;

/**
 * Коробка конструкции. Координаты относительно оси входа (x = 0) и верха (y = 0);
 * выход — на той же оси внизу (y = height).
 */
interface Box {
  readonly shapes: Shape[];
  readonly lines: DraftLine[];
  readonly labels: Label[];
  readonly junctions: Junction[];
  /** Края всего содержимого. */
  minX: number;
  maxX: number;
  /** Края фигур: от них боковые линии отходят на `side`, от линий — на `step`. */
  shapeMinX: number;
  shapeMaxX: number;
  height: number;
  /** Верхний порт фигуры или точка соединения на входе коробки. */
  entry?: BoxEndpoint;
  /** Нижний порт фигуры или точка соединения на выходе коробки. */
  exit?: BoxEndpoint;
}

const emptyBox = (): Box => ({
  shapes: [],
  lines: [],
  labels: [],
  junctions: [],
  minX: 0,
  maxX: 0,
  shapeMinX: 0,
  shapeMaxX: 0,
  height: 0,
});

const shift = (point: Point, dx: number, dy: number): Point => ({
  x: point.x + dx,
  y: point.y + dy,
});

/** Копирует содержимое коробки со сдвигом, указывая ближайшую ветку для её верхних шагов. */
function place(target: Box, child: Box, dx: number, dy: number, branch?: StepBranch): void {
  for (const shape of child.shapes) {
    const context = shape.stepContext;
    target.shapes.push({
      ...shape,
      x: shape.x + dx,
      y: shape.y + dy,
      ...(branch && context && context.branch === undefined
        ? { stepContext: { ...context, branch } }
        : {}),
    });
  }
  for (const line of child.lines) {
    target.lines.push({ ...line, points: line.points.map((p) => shift(p, dx, dy)) });
  }
  for (const junction of child.junctions) {
    target.junctions.push({ ...junction, point: shift(junction.point, dx, dy) });
  }
  for (const label of child.labels)
    target.labels.push({ ...label, x: label.x + dx, y: label.y + dy });
  target.minX = Math.min(target.minX, child.minX + dx);
  target.maxX = Math.max(target.maxX, child.maxX + dx);
  if (child.shapes.length > 0) {
    target.shapeMinX = Math.min(target.shapeMinX, child.shapeMinX + dx);
    target.shapeMaxX = Math.max(target.shapeMaxX, child.shapeMaxX + dx);
  }
}

function line(
  points: Point[],
  from: BoxEndpoint | undefined,
  to: BoxEndpoint | undefined,
  exit?: ExitLabel,
): DraftLine {
  if (from === undefined || to === undefined) throw new Error("нет точки соединения линии");
  return {
    points,
    ...(typeof from === "string"
      ? { from, source: { kind: "port", shapeId: from, side: exit === "нет" ? "right" : "bottom" } }
      : { source: from }),
    ...(typeof to === "string"
      ? { to, target: { kind: "port", shapeId: to, side: "top" } }
      : { target: to }),
    ...(exit === undefined ? {} : { exit }),
  };
}

const unsupportedMark = "пока не поддерживается";

/** Простой шаг: один блок процесса или данных, без вложенных шагов. */
type SimpleStep = Extract<Step, { kind: "process" | "input" | "output" | "unsupported" }>;
type DecisionStep = Extract<Step, { kind: "if" | "while" }>;

const isSimple = (step: Step): step is SimpleStep =>
  step.kind === "process" ||
  step.kind === "input" ||
  step.kind === "output" ||
  step.kind === "unsupported";

const simpleKind = (step: SimpleStep): "process" | "data" =>
  step.kind === "input" || step.kind === "output" ? "data" : "process";

const simpleText = (step: SimpleStep): Text =>
  step.kind === "unsupported"
    ? joinText(step.firstLine, [{ kind: "break" }], unsupportedMark)
    : step.text;

/** Шаги одной оси. Ветка «нет» начинает собственную ось справа. */
function* axisSteps(steps: readonly Step[]): Generator<Step> {
  for (const step of steps) {
    yield step;
    if (step.kind === "if") yield* axisSteps(step.then);
    if (step.kind === "while") yield* axisSteps(step.body);
  }
}

function* allSteps(steps: readonly Step[]): Generator<Step> {
  for (const step of axisSteps(steps)) {
    yield step;
    if (step.kind === "if") yield* allSteps(step.else);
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
  #nextJunctionId = 1;
  readonly #lines = new Map<Step, readonly TextLine[]>();
  readonly #blocks = new Map<SimpleStep, PendingBlock>();
  readonly #terminators: readonly [PendingBlock, PendingBlock];
  readonly options: LayoutOptions;
  /** Общая высота процессов, данных и терминаторов. */
  readonly blockHeight: number;
  readonly decisionHeight: number;

  constructor(options: LayoutOptions, program: Program) {
    this.options = options;
    const { style, rules } = options;
    const startLines = symbolLines("terminator", joinText("Начало"), style, rules);
    const endLines = symbolLines("terminator", joinText("Конец"), style, rules);
    let maxBlockHeight = Math.max(
      blockHeight(startLines, style, rules),
      blockHeight(endLines, style, rules),
    );
    let maxDecisionHeight = rules.decisionMinHeight;
    for (const step of allSteps(program.body)) {
      if (isSimple(step)) {
        const lines = symbolLines(simpleKind(step), simpleText(step), style, rules);
        this.#lines.set(step, lines);
        maxBlockHeight = Math.max(maxBlockHeight, blockHeight(lines, style, rules));
      } else {
        const lines = symbolLines("decision", step.condition, style, rules);
        this.#lines.set(step, lines);
        maxDecisionHeight = Math.max(maxDecisionHeight, decisionSize(lines, style, rules).height);
      }
    }
    this.blockHeight = maxBlockHeight;
    this.decisionHeight = maxDecisionHeight;
    this.#terminators = [this.terminator(startLines, "start"), this.terminator(endLines, "end")];
  }

  linesFor(step: Step): readonly TextLine[] {
    const lines = this.#lines.get(step);
    if (!lines) throw new Error("текст шага не подготовлен");
    return lines;
  }

  pending(step: SimpleStep): PendingBlock {
    const cached = this.#blocks.get(step);
    if (cached) return cached;
    const { style, rules } = this.options;
    const kind = simpleKind(step);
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
    return {
      shapes: [shape],
      lines: [],
      labels: [],
      junctions: [],
      minX: shape.x,
      maxX: -shape.x,
      shapeMinX: shape.x,
      shapeMaxX: -shape.x,
      height,
      entry: id,
      exit: id,
    };
  }

  junction(box: Box, point: Point): JunctionRef {
    const id = `j${this.#nextJunctionId++}`;
    box.junctions.push({ id, point });
    return { kind: "junction", junctionId: id };
  }

  labelWidth(text: ExitLabel): number {
    const { style } = this.options;
    return textWidth(style.font, text, style.size * this.options.labelScale);
  }

  /** Подпись у нижнего выхода — справа от линии на середине отрезка `top`…`bottom`. */
  downLabel(top: number, bottom: number): Label {
    const size = this.options.style.size * this.options.labelScale;
    return { x: 0.35 * size, y: (top + bottom) / 2 + 0.35 * size, text: "да" };
  }

  /** Подпись у правого выхода — над линией сразу за углом ромба. */
  rightLabel(cornerX: number, lineY: number): Label {
    const size = this.options.style.size * this.options.labelScale;
    return { x: cornerX + 0.35 * size, y: lineY - 0.4 * size, text: "нет" };
  }

  sequence(boxes: readonly Box[]): Box {
    const result = emptyBox();
    let y = 0;
    boxes.forEach((box, i) => {
      const previous = boxes[i - 1];
      if (previous) {
        result.lines.push(
          line(
            [
              { x: 0, y },
              { x: 0, y: y + this.options.gap },
            ],
            previous.exit,
            box.entry,
          ),
        );
        y += this.options.gap;
      }
      place(result, box, 0, y);
      y += box.height;
    });
    result.height = y;
    const [first, end] = [boxes[0], boxes.at(-1)];
    if (first?.entry) result.entry = first.entry;
    if (end?.exit) result.exit = end.exit;
    return result;
  }

  axisWidths(steps: readonly Step[], terminals: readonly PendingBlock[] = []): AxisWidths {
    let processAndTerminatorWidth = Math.max(0, ...terminals.map((block) => block.width));
    let dataWidth = 0;
    let hasData = false;
    for (const step of axisSteps(steps)) {
      if (!isSimple(step)) continue;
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
  column(
    steps: readonly Step[],
    widths: AxisWidths,
    before: readonly PendingBlock[] = [],
    after: readonly PendingBlock[] = [],
  ): Box {
    const build = (block: PendingBlock) =>
      this.shapeBox(
        block.kind,
        block.kind === "data" ? widths.data : widths.processAndTerminator,
        block.height,
        block.lines,
        { ...block.extra, axisId: widths.id },
      );
    return this.sequence([
      ...before.map(build),
      ...steps.map((step, index) => {
        const box = isSimple(step) ? build(this.pending(step)) : this.compound(step, widths);
        const shape = box.shapes[0];
        if (!shape) throw new Error("нет фигуры шага");
        box.shapes[0] = { ...shape, stepContext: { kind: step.kind, index } };
        return box;
      }),
      ...after.map(build),
    ]);
  }

  compound(step: DecisionStep, widths: AxisWidths): Box {
    return step.kind === "if"
      ? this.ifBox(
          step,
          this.column(step.then, widths),
          this.column(step.else, this.axisWidths(step.else)),
        )
      : this.whileBox(step, this.column(step.body, widths));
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

  ifBox(stepAtDecision: DecisionStep, yes: Box, no: Box): Box {
    const { gap, side, step } = this.options;
    const result = this.decision(stepAtDecision);
    const decision = result.shapes[0];
    if (!decision) throw new Error("нет ромба");
    const half = decision.width / 2;
    const middle = decision.height / 2;
    const branchTop = decision.height + this.options.exitGap;
    const hasYes = yes.height > 0;
    const hasNo = no.height > 0;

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
      place(result, yes, 0, branchTop, { decisionId: decision.id, kind: "then" });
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
      result.lines.push(
        line(
          [
            { x: half, y: middle },
            { x: noAxis, y: middle },
            { x: noAxis, y: branchTop },
          ],
          decision.id,
          no.entry,
          "нет",
        ),
      );
      place(result, no, noAxis, branchTop, { decisionId: decision.id, kind: "else" });
      noBottom = branchTop + no.height;
    }

    const merge = Math.max(yesBottom, noBottom) + gap;
    const junction = this.junction(result, { x: 0, y: merge });
    result.exit = junction;
    result.labels.push(this.downLabel(decision.height, hasYes ? branchTop : merge), noLabel);
    result.lines.push(
      hasYes
        ? line(
            [
              { x: 0, y: yesBottom },
              { x: 0, y: merge },
            ],
            yes.exit,
            junction,
          )
        : line(
            [
              { x: 0, y: decision.height },
              { x: 0, y: merge },
            ],
            decision.id,
            junction,
            "да",
          ),
    );
    result.lines.push(
      hasNo
        ? line(
            [
              { x: noAxis, y: noBottom },
              { x: noAxis, y: merge },
              { x: 0, y: merge },
            ],
            no.exit,
            junction,
          )
        : line(
            [
              { x: half, y: middle },
              { x: noAxis, y: middle },
              { x: noAxis, y: merge },
              { x: 0, y: merge },
            ],
            decision.id,
            junction,
            "нет",
          ),
    );
    result.maxX = Math.max(result.maxX, noAxis, noLabel.x + this.labelWidth("нет"));
    result.height = merge;
    return result;
  }

  whileBox(stepAtDecision: DecisionStep, body: Box): Box {
    const { gap, side, step } = this.options;
    const symbol = this.decision(stepAtDecision);
    const decision = symbol.shapes[0];
    if (!decision) throw new Error("нет ромба");
    const half = decision.width / 2;
    const top = gap;
    const middle = top + decision.height / 2;
    const bottomOfDecision = top + decision.height;
    const hasBody = body.height > 0;

    const result = emptyBox();
    // Над ромбом — отрезок линии: в него входит возврат.
    const entry = this.junction(result, { x: 0, y: 0 });
    result.entry = entry;
    result.lines.push(
      line(
        [
          { x: 0, y: 0 },
          { x: 0, y: top },
        ],
        entry,
        decision.id,
      ),
    );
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
      place(result, body, 0, bodyTop, { decisionId: decision.id, kind: "body" });
      bodyBottom = bodyTop + body.height;
    }

    // Возврат: вниз, влево (на `side` от фигур и на `step` от линий), вверх, вправо в линию над ромбом.
    const backY = bodyBottom + gap;
    const backX = Math.min(
      Math.min(hasBody ? body.shapeMinX : 0, -half) - side,
      (hasBody ? body.minX : 0) - step,
    );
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
        entry,
        hasBody ? undefined : "да",
      ),
    );

    // Выход «нет»: вправо правее тела, вниз ниже возврата, влево в линию под циклом.
    const noLabel = this.rightLabel(half, middle);
    const exitY = backY + gap;
    const loopExit = this.junction(result, { x: 0, y: exitY });
    result.exit = loopExit;
    const noX = Math.max(
      Math.max(hasBody ? body.shapeMaxX : 0, half) + side,
      noLabel.x + this.labelWidth("нет") + step,
      (hasBody ? body.maxX : 0) + step,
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
        loopExit,
        "нет",
      ),
    );
    result.labels.push(
      this.downLabel(bottomOfDecision, hasBody ? bottomOfDecision + this.options.exitGap : backY),
      noLabel,
    );

    result.minX = Math.min(result.minX, backX);
    result.maxX = Math.max(result.maxX, noX);
    result.height = exitY;
    return result;
  }

  program(program: Program): Drawing {
    const { margin, arrowRule, style, rules, strokeWidth, labelScale } = this.options;
    const [start, end] = this.#terminators;
    const widths = this.axisWidths(program.body, this.#terminators);
    const box = this.column(program.body, widths, [start], [end]);
    const dx = margin - box.minX;
    const dy = margin;
    const moved = emptyBox();
    place(moved, box, dx, dy);
    return {
      width: box.maxX - box.minX + 2 * margin,
      height: box.height + 2 * margin,
      shapes: moved.shapes,
      lines: moved.lines.map((draft) => ({ ...draft, arrows: arrowsOf(draft.points, arrowRule) })),
      junctions: moved.junctions,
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
