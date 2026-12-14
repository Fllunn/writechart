// Общее состояние одной раскладки: параметры, размеры, номера фигур и осей, размещение веток.
import type { Program } from "../structure.ts";
import { boxAroundShape, type Box } from "./box.ts";
import { Measurements, type AxisWidths, type PendingBlock } from "./measure.ts";
import type { LayoutOptions } from "./options.ts";
import { IfPlacementState } from "./placement.ts";
import { stepSource, type DecisionStep } from "./steps.ts";
import { decisionWidth, type SymbolKind } from "./symbol-geometry.ts";
import type { TextLine } from "./symbols.ts";

/** Номера следующей фигуры и оси: вариант раскладки перестраивается с тех же номеров. */
export interface Checkpoint {
  readonly shape: number;
  readonly axis: number;
}

export class LayoutContext {
  #nextShapeId = 1;
  #nextAxisId = 1;
  readonly options: LayoutOptions;
  readonly measure: Measurements;
  readonly placements = new IfPlacementState();

  constructor(options: LayoutOptions, program: Program) {
    this.options = options;
    this.measure = new Measurements(options, program);
  }

  checkpoint(): Checkpoint {
    return { shape: this.#nextShapeId, axis: this.#nextAxisId };
  }

  restore({ shape, axis }: Checkpoint): void {
    this.#nextShapeId = shape;
    this.#nextAxisId = axis;
  }

  nextAxisId(): number {
    return this.#nextAxisId++;
  }

  shapeBox(
    kind: SymbolKind,
    width: number,
    height: number,
    lines: readonly TextLine[],
    extra: PendingBlock["extra"],
  ): Box {
    return boxAroundShape({
      id: `b${this.#nextShapeId++}`,
      kind,
      x: -width / 2,
      y: 0,
      width,
      height,
      lines,
      ...extra,
    });
  }

  /** Блок шириной колонки своей оси. */
  block(block: PendingBlock, widths: AxisWidths): Box {
    return this.shapeBox(
      block.kind,
      block.kind === "data" ? widths.data : widths.processAndTerminator,
      block.height,
      block.lines,
      { ...block.extra, axisId: widths.id },
    );
  }

  decision(step: DecisionStep): Box {
    const height = this.measure.decisionHeight;
    return this.shapeBox("decision", decisionWidth(height), height, this.measure.linesFor(step), {
      dashed: false,
      ...stepSource(step),
    });
  }
}
