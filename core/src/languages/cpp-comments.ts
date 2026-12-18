import type { StepBase } from "../structure.ts";
import { commentNodes } from "./conversion.ts";
import { withRelatedLines } from "./related-lines.ts";
import type { SyntaxNode } from "./syntax-node.ts";

function commentLines(source: string): string[] {
  const text = source.startsWith("//") ? source.slice(2) : source.slice(2, -2);
  return text
    .split("\n")
    .map((line) => line.trim().replace(/^\*\s?/, ""))
    .filter((line) => line !== "");
}

/** Комментарий инструкции: текст по строкам и строки кода (с 1), где он стоит. */
export interface CppComment {
  readonly text: readonly string[];
  readonly lines: readonly number[];
}

/** Шаг с комментарием: строки связаны всегда, текст — только при `text` (параметр `comments`). */
export function withCppComment<T extends StepBase>(
  step: T,
  found: CppComment | undefined,
  text: boolean,
): T {
  const commented = found && text ? { ...step, comment: found.text } : step;
  return withRelatedLines(commented, found?.lines ?? []);
}

export function takeComment(
  comments: Map<number, CppComment>,
  line: number,
  visible: boolean,
): StepBase {
  const found = comments.get(line);
  comments.delete(line);
  return withCppComment({ line }, found, visible);
}

const merge = (left: CppComment | undefined, right: CppComment): CppComment => ({
  text: [...(left?.text ?? []), ...right.text],
  lines: [...(left?.lines ?? []), ...right.lines],
});

/** Комментарий относится к первой инструкции на той же строке или к соседней строке ниже. */
export function collectCppComments(root: SyntaxNode): Map<number, CppComment> {
  const source = root.text.split("\n");
  const firstRow = root.startPosition.row;
  const comments = commentNodes(root);

  const byLine = new Map<number, CppComment>();
  const none: CppComment = { text: [], lines: [] };
  let leading = none;
  let followingRow = -1;
  for (const comment of comments) {
    const { row, column } = comment.startPosition;
    const { row: endRow, column: endColumn } = comment.endPosition;
    const offset = row === firstRow ? root.startPosition.column : 0;
    const before = source[row - firstRow]?.slice(0, column - offset).trim();
    const after = source[endRow - firstRow]
      ?.slice(endColumn - (endRow === firstRow ? offset : 0))
      .trim();
    if (followingRow !== row && leading.lines.length > 0) {
      byLine.set(followingRow + 1, leading);
      leading = none;
    }
    const rows = Array.from({ length: endRow - row + 1 }, (_, index) => row + index + 1);
    leading = merge(leading, { text: commentLines(comment.text), lines: rows });
    if (before || after) {
      const line = (before ? row : endRow) + 1;
      byLine.set(line, merge(byLine.get(line), leading));
      leading = none;
      followingRow = -1;
    } else {
      followingRow = endRow + 1;
    }
  }
  if (leading.lines.length > 0) byLine.set(followingRow + 1, leading);
  return byLine;
}
