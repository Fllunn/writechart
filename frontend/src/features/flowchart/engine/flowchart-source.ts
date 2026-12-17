import type { SourceRange } from "@writechart/core/flowchart";

export interface FlowchartSourceBlock extends SourceRange {
  readonly id: string;
  readonly sheet: number;
  /** Строки вне диапазона, которые относятся к блоку: `else`, комментарий над инструкцией. */
  readonly relatedLines?: readonly number[];
}

interface SourcePage {
  readonly drawing: {
    readonly shapes: readonly {
      readonly id: string;
      readonly sourceRange?: SourceRange;
      readonly relatedLines?: readonly number[];
    }[];
  };
}

export function collectSourceBlocks(pages: readonly SourcePage[] | null): FlowchartSourceBlock[] {
  return (pages ?? []).flatMap(({ drawing }, sheet) =>
    drawing.shapes.flatMap(({ id, sourceRange, relatedLines }) =>
      sourceRange ? [{ id, sheet, ...sourceRange, ...(relatedLines ? { relatedLines } : {}) }] : [],
    ),
  );
}

/** Блок строки: самый узкий диапазон с этой строкой, иначе блок, у которого она связанная. */
export function blockAtLine(blocks: readonly FlowchartSourceBlock[], line: number) {
  let best: FlowchartSourceBlock | undefined;
  for (const block of blocks) {
    if (line < block.startLine || line > block.endLine) continue;
    if (!best || block.endLine - block.startLine < best.endLine - best.startLine) best = block;
  }
  return best ?? blocks.find(({ relatedLines }) => relatedLines?.includes(line));
}
