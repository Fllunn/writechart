import { joinText, type Text } from "../text.ts";
import type { SyntaxNode } from "./syntax-node.ts";

type Position = SyntaxNode["startPosition"];

function lineOffsets(source: string): number[] {
  const starts = [0];
  for (let i = source.indexOf("\n"); i >= 0; i = source.indexOf("\n", i + 1)) {
    starts.push(i + 1);
  }
  return starts;
}

/** Заменяет целые выражения по позициям узлов, сохраняя исходный текст между ними. */
export function rewriteExpressionSource(
  root: SyntaxNode,
  replacement: (node: SyntaxNode) => Text | null | undefined,
): Text | undefined {
  const changes: { node: SyntaxNode; value: Text }[] = [];
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    const value = replacement(node);
    if (value === null) continue;
    if (value !== undefined) changes.push({ node, value });
    else for (const child of node.namedChildren.toReversed()) pending.push(child);
  }
  if (changes.length === 0) return undefined;
  const source = root.text;
  const starts = lineOffsets(source);
  const start = root.startPosition;
  const offset = (at: Position) => {
    const row = at.row - start.row;
    return row === 0 ? at.column - start.column : (starts[row] ?? source.length) + at.column;
  };
  const parts: (string | Text)[] = [];
  let previous = 0;
  for (const { node, value } of changes) {
    parts.push(source.slice(previous, offset(node.startPosition)), value);
    previous = offset(node.endPosition);
  }
  return joinText(...parts, source.slice(previous));
}
