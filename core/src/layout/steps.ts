// Шаги структуры с точки зрения раскладки: какой фигурой рисуются и какие шаги вложены.
import type {
  CaseArm,
  CaseStep,
  ForStep,
  IfStep,
  RepeatStep,
  Step,
  TransferStep,
  WhileStep,
} from "../structure.ts";
import { joinText, type Text } from "../text.ts";
import type { SourceRange } from "../source-range.ts";
import type { IfPlacement } from "./branch.ts";
import type { SymbolKind } from "./symbol-geometry.ts";

export type DecisionStep = IfStep | WhileStep | RepeatStep | CaseArm;

export function stepSource(step: {
  readonly line: number;
  readonly sourceRange?: SourceRange;
  readonly relatedLines?: readonly number[];
}) {
  const { line, sourceRange, relatedLines } = step;
  return {
    sourceLine: line,
    sourceRange: sourceRange ?? { startLine: line, endLine: line },
    ...(relatedLines && relatedLines.length > 0 ? { relatedLines } : {}),
  };
}
export type LoopStep = ForStep | WhileStep | RepeatStep;
/** Шаг, который рисуется одним блоком: процесс, данные, подготовка, возврат со значением. */
export type BlockStep =
  | Exclude<Step, DecisionStep | CaseStep | TransferStep>
  | (TransferStep & { kind: "return" });
export type BlockKind = Exclude<SymbolKind, "decision">;

const unsupportedMark = "пока не поддерживается";

export const isBlock = (step: Step): step is BlockStep => {
  switch (step.kind) {
    case "if":
    case "while":
    case "repeat":
    case "case":
    case "break":
    case "continue":
      return false;
    case "return":
      return step.text.length > 0;
    default:
      return true;
  }
};

export function blockKind(step: BlockStep): BlockKind {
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

export function blockText(step: BlockStep): Text {
  switch (step.kind) {
    case "unsupported":
      return joinText(step.firstLine, [{ kind: "break" }], unsupportedMark);
    case "return":
      return joinText("Возврат ", step.text);
    default:
      return step.text;
  }
}

/** Ветки `if`: нижняя продолжает ось, боковая начинает свою. */
export function ifBranches(step: IfStep, placement?: IfPlacement) {
  return placement?.down === "no"
    ? { down: step.else, aside: step.then }
    : { down: step.then, aside: step.else };
}

export type IfPlacements = ReadonlyMap<IfStep, IfPlacement>;

/** Вложенные шаги на оси шага: нижняя ветка `if`, тело цикла. */
function axisChildren(step: Step, placements?: IfPlacements): readonly Step[] {
  switch (step.kind) {
    case "if":
      return ifBranches(step, placements?.get(step)).down;
    case "while":
    case "repeat":
    case "for":
      return step.body;
    case "case":
      return step.otherwise;
    default:
      return [];
  }
}

/** Шаги одной оси. Боковая ветка `if` и `else` цикла начинают собственную ось. */
export function* axisSteps(steps: readonly Step[], placements?: IfPlacements): Generator<Step> {
  for (const step of steps) {
    yield step;
    yield* axisSteps(axisChildren(step, placements), placements);
  }
}

/** Все шаги в глубину. У `if` и `for` ветка `else` обходится раньше основной. */
export function* allSteps(steps: readonly Step[]): Generator<Step> {
  for (const step of steps) {
    yield step;
    if (step.kind === "if" || step.kind === "for") yield* allSteps(step.else);
    if (step.kind === "case") {
      for (const arm of step.arms) yield* allSteps(arm.body);
    }
    yield* allSteps(axisChildren(step));
  }
}
