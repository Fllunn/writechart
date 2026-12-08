import type { SyntaxNode } from "./syntax-node.ts";

function commentLines(source: string): string[] {
  const text = source.startsWith("//") ? source.slice(2) : source.slice(2, -2);
  return text
    .split("\n")
    .map((line) => line.trim().replace(/^\*\s?/, ""))
    .filter((line) => line !== "");
}

/** Комментарий относится к первой инструкции на той же строке или к соседней строке ниже. */
export function collectCppComments(root: SyntaxNode): Map<number, string[]> {
  const source = root.text.split("\n");
  const firstRow = root.startPosition.row;
  const comments: SyntaxNode[] = [];
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.type === "comment") comments.push(node);
    else for (const child of node.namedChildren.toReversed()) pending.push(child);
  }

  const byLine = new Map<number, string[]>();
  let leading: string[] = [];
  let followingRow = -1;
  for (const comment of comments) {
    const { row, column } = comment.startPosition;
    const { row: endRow, column: endColumn } = comment.endPosition;
    const offset = row === firstRow ? root.startPosition.column : 0;
    const before = source[row - firstRow]?.slice(0, column - offset).trim();
    const after = source[endRow - firstRow]
      ?.slice(endColumn - (endRow === firstRow ? offset : 0))
      .trim();
    if (followingRow !== row && leading.length > 0) {
      byLine.set(followingRow + 1, leading);
      leading = [];
    }
    leading.push(...commentLines(comment.text));
    if (before || after) {
      const line = (before ? row : endRow) + 1;
      byLine.set(line, [...(byLine.get(line) ?? []), ...leading]);
      leading = [];
      followingRow = -1;
    } else {
      followingRow = endRow + 1;
    }
  }
  if (leading.length > 0) byLine.set(followingRow + 1, leading);
  return byLine;
}
