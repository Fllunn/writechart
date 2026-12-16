import type { SourceRange } from "@writechart/core/flowchart";

export interface FlowchartSourceBlock extends SourceRange {
  readonly id: string;
  readonly sheet: number;
}

interface SourcePage {
  readonly drawing: {
    readonly shapes: readonly { readonly id: string; readonly sourceRange?: SourceRange }[];
  };
}

export function collectSourceBlocks(pages: readonly SourcePage[] | null): FlowchartSourceBlock[] {
  return (pages ?? []).flatMap(({ drawing }, sheet) =>
    drawing.shapes.flatMap(({ id, sourceRange }) =>
      sourceRange ? [{ id, sheet, ...sourceRange }] : [],
    ),
  );
}

export function blockAtLine(blocks: readonly FlowchartSourceBlock[], line: number) {
  let best: FlowchartSourceBlock | undefined;
  for (const block of blocks) {
    if (line < block.startLine || line > block.endLine) continue;
    if (!best || block.endLine - block.startLine < best.endLine - best.startLine) best = block;
  }
  return best;
}
