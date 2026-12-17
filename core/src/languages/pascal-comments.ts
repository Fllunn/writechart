import type { Step, Subprogram } from "../structure.ts";
import { commentNodes } from "./conversion.ts";
import { withRelatedLines } from "./related-lines.ts";
import type { SyntaxNode } from "./syntax-node.ts";

type Position = SyntaxNode["startPosition"];

export interface CommentTarget {
  readonly item: Step | Subprogram;
  readonly start: Position;
  readonly end: Position;
}

const headerEnds = new Map([
  ["if", "kThen"],
  ["ifElse", "kThen"],
  ["while", "kDo"],
  ["for", "kDo"],
  ["repeat", "kRepeat"],
  ["case", "kOf"],
]);

export function commentTargets(node: SyntaxNode, item: Step | Subprogram): CommentTarget[] {
  const endType = headerEnds.get(node.type);
  const header = node.namedChildren.find(({ type }) => type === endType);
  if (!header) return [{ item, start: node.startPosition, end: node.endPosition }];
  const until = node.type === "repeat" && node.namedChildren.find(({ type }) => type === "kUntil");
  return [
    { item, start: node.startPosition, end: header.endPosition },
    { item, start: until ? until.startPosition : node.startPosition, end: node.endPosition },
  ];
}

export function textWithoutComments(node: SyntaxNode): string {
  const comments = commentNodes(node);
  const source = node.text;
  if (!comments.length) return source;
  const lineStarts = [0];
  for (const line of source.split("\n")) {
    lineStarts.push((lineStarts.at(-1) ?? 0) + line.length + 1);
  }
  const start = node.startPosition;
  const index = ({ row, column }: Position) =>
    row === start.row ? column - start.column : (lineStarts[row - start.row] ?? 0) + column;
  let end = 0;
  const parts: string[] = [];
  for (const comment of comments) {
    parts.push(source.slice(end, index(comment.startPosition)));
    end = index(comment.endPosition);
  }
  return parts.concat(source.slice(end)).join(" ");
}

const compare = (a: Position, b: Position) => a.row - b.row || a.column - b.column;

function targetsByEnd(targets: readonly CommentTarget[]): Map<number, CommentTarget[]> {
  const rows = new Map<number, CommentTarget[]>();
  for (const target of targets) {
    const row = rows.get(target.end.row) ?? [];
    row.push(target);
    rows.set(target.end.row, row);
  }
  return rows;
}

function textOf(node: SyntaxNode): string[] {
  return node.text
    .replace(/^(?:\/\/|\(\*|\{)/, "")
    .replace(/(?:\*\)|\})$/, (end) => (node.text.startsWith("//") ? end : ""))
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

interface Annotation {
  readonly text: string[];
  readonly lines: number[];
}

/** Строки комментария — связанные строки цели; текст — только при `text`. */
function annotate(item: Step | Subprogram, annotation: Annotation, text: boolean): void {
  const { relatedLines } = withRelatedLines(item, annotation.lines);
  Object.assign(item, {
    ...(text ? { comment: annotation.text } : {}),
    ...(relatedLines ? { relatedLines } : {}),
  });
}

/** Строки узла в коде, с 1. */
const rowsOf = (node: SyntaxNode) =>
  Array.from(
    { length: node.endPosition.row - node.startPosition.row + 1 },
    (_, index) => node.startPosition.row + index + 1,
  );

/**
 * После преобразования в шаги у каждой аннотации есть только одна цель. Строки комментария
 * всегда становятся связанными строками цели; текст кладётся в шаг только при `text`.
 */
export function attachPascalComments(
  root: SyntaxNode,
  targets: readonly CommentTarget[],
  text: boolean,
): void {
  const lines = root.text.split("\n");
  const comments = commentNodes(root);
  const ownLine = (node: SyntaxNode) => {
    const { row, column } = node.startPosition;
    return (lines[row] ?? "").slice(0, column).trim() === "";
  };
  const above = comments.filter(ownLine);
  const starts = new Map<number, CommentTarget>();
  for (const target of targets.toSorted((a, b) => a.start.column - b.start.column)) {
    if (!starts.has(target.start.row)) starts.set(target.start.row, target);
  }
  const following = new Map<SyntaxNode, CommentTarget>();
  for (const node of above.toReversed()) {
    const row = node.endPosition.row + 1;
    const target = starts.get(row);
    if (target) {
      following.set(node, target);
      starts.set(node.startPosition.row, target);
    }
  }
  const byEnd = targetsByEnd(targets);
  const headers = targets
    .filter(({ item }) => "signature" in item)
    .sort((a, b) => compare(a.start, b.start));
  let headerIndex = 0;
  const annotations = new Map<Step | Subprogram, Annotation>();
  for (const node of comments) {
    const position = node.startPosition;
    const { row, column } = position;
    let header = headers[headerIndex];
    while (header && compare(header.end, position) < 0) {
      headerIndex += 1;
      header = headers[headerIndex];
    }
    const inHeader =
      header && compare(header.start, position) <= 0 && compare(node.endPosition, header.end) <= 0
        ? header
        : undefined;
    const target =
      inHeader ??
      (ownLine(node)
        ? following.get(node)
        : byEnd
            .get(row)
            ?.filter(({ end }) => end.column <= column)
            .sort((a, b) => b.end.column - a.end.column || b.start.column - a.start.column)[0]);
    if (!target) continue;
    const lines = textOf(node);
    if (!lines.length) continue;
    const annotation = annotations.get(target.item) ?? { text: [], lines: [] };
    annotation.text.push(...lines);
    annotation.lines.push(...rowsOf(node));
    annotations.set(target.item, annotation);
  }
  for (const [item, annotation] of annotations) annotate(item, annotation, text);
}
