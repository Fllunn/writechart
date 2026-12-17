// Тексты и размеры фигур до раскладки: общая высота блоков и ромбов, ширины по тексту.
import type { Shape } from "../drawing.ts";
import type { Program, Step } from "../structure.ts";
import { joinText } from "../text.ts";
import { commentSize, type CommentSize } from "./comments.ts";
import type { LayoutOptions } from "./options.ts";
import {
  allSteps,
  blockKind,
  blockText,
  isBlock,
  stepSource,
  type BlockKind,
  type BlockStep,
  type DecisionStep,
} from "./steps.ts";
import { blockHeight, blockWidth, decisionSize, symbolLines, type TextLine } from "./symbols.ts";

/** Блок, ещё не поставленный: размеры известны, ширина колонки — нет. */
export interface PendingBlock {
  readonly kind: BlockKind;
  readonly lines: readonly TextLine[];
  readonly height: number;
  readonly width: number;
  readonly extra: Pick<
    Shape,
    "dashed" | "role" | "sourceLine" | "sourceRange" | "relatedLines" | "axisId"
  >;
}

/** Ширины колонок одной вертикальной оси. */
export interface AxisWidths {
  readonly id: number;
  readonly processAndTerminator: number;
  readonly data: number;
}

export class Measurements {
  readonly #options: Pick<LayoutOptions, "style" | "rules">;
  readonly #lines = new Map<Step | DecisionStep, readonly TextLine[]>();
  readonly #blocks = new Map<BlockStep, PendingBlock>();
  readonly #comments = new Map<readonly string[], CommentSize>();
  /** Общая высота процессов, данных и терминаторов. */
  readonly blockHeight: number;
  readonly decisionHeight: number;
  /** «Начало» основной программы, затем подпрограмм в порядке `program.subprograms`. */
  readonly starts: readonly PendingBlock[];
  readonly end: PendingBlock;

  constructor(options: Pick<LayoutOptions, "style" | "rules" | "appearance">, program: Program) {
    this.#options = options;
    const { style, rules, appearance } = options;
    const startLabel = appearance?.startLabel?.trim() || "Начало";
    const endLabel = appearance?.endLabel?.trim() || "Конец";
    const subprograms = program.subprograms ?? [];
    const startLines = [
      joinText(startLabel),
      ...subprograms.map((part) => joinText(startLabel, [{ kind: "break" }], part.signature)),
    ].map((text) => symbolLines("terminator", text, style, rules));
    const endLines = symbolLines("terminator", joinText(endLabel), style, rules);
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
        } else {
          const decisions = step.kind === "case" ? step.arms : "condition" in step ? [step] : [];
          for (const decision of decisions) {
            const lines = symbolLines("decision", decision.condition, style, rules);
            this.#lines.set(decision, lines);
            maxDecisionHeight = Math.max(
              maxDecisionHeight,
              decisionSize(lines, style, rules).height,
            );
          }
        }
      }
    }
    this.blockHeight = maxBlockHeight;
    this.decisionHeight = maxDecisionHeight;
    this.starts = startLines.map((lines) => this.#terminator(lines, "start"));
    this.end = this.#terminator(endLines, "end");
  }

  linesFor(step: Step | DecisionStep): readonly TextLine[] {
    const lines = this.#lines.get(step);
    if (!lines) throw new Error("текст шага не подготовлен");
    return lines;
  }

  /** Размер комментария шага или подпрограммы; нет комментария — `undefined`. */
  comment(item: { readonly comment?: readonly string[] }): CommentSize | undefined {
    const text = item.comment;
    if (!text) return undefined;
    const cached = this.#comments.get(text);
    if (cached) return cached;
    const size = commentSize(this.#options, text);
    this.#comments.set(text, size);
    return size;
  }

  pending(step: BlockStep): PendingBlock {
    const cached = this.#blocks.get(step);
    if (cached) return cached;
    const { style, rules } = this.#options;
    const kind = blockKind(step);
    const lines = this.linesFor(step);
    const block = {
      kind,
      lines,
      height: this.blockHeight,
      width: blockWidth(kind, lines, this.blockHeight, style, rules),
      extra: { dashed: step.kind === "unsupported", ...stepSource(step) },
    };
    this.#blocks.set(step, block);
    return block;
  }

  #terminator(lines: readonly TextLine[], role: "start" | "end"): PendingBlock {
    const { style, rules } = this.#options;
    return {
      kind: "terminator",
      lines,
      height: this.blockHeight,
      width: blockWidth("terminator", lines, this.blockHeight, style, rules),
      extra: { dashed: false, role },
    };
  }
}
