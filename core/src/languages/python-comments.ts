// Комментарии `#` → комментарии шагов (design, решение 1). Привязка по строкам кода:
// tree-sitter кладёт узел `comment` туда, где он оказался при разборе, а не к инструкции.
import type { Program, Step, Subprogram } from "../structure.ts";
import type { SyntaxNode } from "./syntax-node.ts";

/** Комментарий в коде: строка и столбец с 0, текст без `#`, один ли он на строке. */
interface SourceComment {
  readonly row: number;
  readonly column: number;
  readonly text: string;
  readonly ownLine: boolean;
}

/** Инструкция: где начинается, до какой строки заголовок и к какой строке шага относится. */
interface SourceStatement {
  readonly row: number;
  readonly column: number;
  readonly headerEndRow: number;
  /** Строка шага (с 1): у `def` с декоратором — строка `def`. */
  readonly line: number;
}

/** Узлы, которые в Python стоят на месте инструкции: дети `module` и `block`, плюс `elif`/`else`. */
const clauseTypes = new Set(["elif_clause", "else_clause", "except_clause", "finally_clause"]);

const commentText = (text: string) => text.replace(/^#/, "").replace(/^ /, "").trimEnd();

function headerEnd(node: SyntaxNode): number {
  const colon = node.children.find((child) => child.type === ":");
  return colon ? colon.startPosition.row : node.endPosition.row;
}

function stepLine(node: SyntaxNode): number {
  const definition =
    node.type === "decorated_definition" ? node.childForFieldName("definition") : null;
  return (definition ?? node).startPosition.row + 1;
}

function collect(root: SyntaxNode, lines: readonly string[]) {
  const comments: SourceComment[] = [];
  const statements: SourceStatement[] = [];
  const visit = (node: SyntaxNode, inStatementList: boolean) => {
    if (node.type === "comment") {
      const { row, column } = node.startPosition;
      const before = (lines[row] ?? "").slice(0, column);
      comments.push({ row, column, text: commentText(node.text), ownLine: before.trim() === "" });
      return;
    }
    if ((inStatementList || clauseTypes.has(node.type)) && node.type !== "comment") {
      statements.push({
        row: node.startPosition.row,
        column: node.startPosition.column,
        headerEndRow: headerEnd(node),
        line: stepLine(node),
      });
    }
    const list = node.type === "module" || node.type === "block";
    for (const child of node.children) visit(child, list);
  };
  visit(root, false);
  return { comments, statements };
}

/** Текст комментариев по строке шага (с 1). */
export function commentsByLine(root: SyntaxNode): Map<number, readonly string[]> {
  const lines = root.text.split("\n");
  const { comments, statements } = collect(root, lines);
  const ownLine = new Map(comments.filter((c) => c.ownLine).map((c) => [c.row, c]));
  const trailing = new Map(comments.filter((c) => !c.ownLine).map((c) => [c.row, c]));
  // На строке несколько инструкций — комментарий у первой (с меньшим столбцом).
  const ordered = statements.toSorted((a, b) => a.row - b.row || a.column - b.column);
  const claimed = new Set<number>();
  const result = new Map<number, readonly string[]>();
  for (const statement of ordered) {
    const above: string[] = [];
    for (let row = statement.row - 1; ; row -= 1) {
      const comment = ownLine.get(row);
      if (!comment || comment.column !== statement.column) break;
      above.unshift(comment.text);
    }
    const after: string[] = [];
    for (let row = statement.row; row <= statement.headerEndRow; row += 1) {
      const comment = trailing.get(row);
      if (comment && !claimed.has(row)) {
        claimed.add(row);
        after.push(comment.text);
      }
    }
    const text = [...above, ...after].filter((line) => line !== "");
    if (text.length > 0 && !result.has(statement.line)) result.set(statement.line, text);
  }
  return result;
}

function withComment<T extends Step | Subprogram>(
  item: T,
  byLine: Map<number, readonly string[]>,
): T {
  const comment = byLine.get(item.line);
  if (!comment) return item;
  // Комментарий у первого шага строки: `a = 1; b = 2  # c`.
  byLine.delete(item.line);
  return { ...item, comment };
}

function attachSteps<T extends Step>(
  steps: readonly T[],
  byLine: Map<number, readonly string[]>,
): T[] {
  return steps.map((original) => {
    const step = withComment(original, byLine);
    switch (step.kind) {
      case "if":
        return {
          ...step,
          then: attachSteps(step.then, byLine),
          else: attachSteps(step.else, byLine),
        };
      case "while":
        return { ...step, body: attachSteps(step.body, byLine) };
      case "for":
        return {
          ...step,
          body: attachSteps(step.body, byLine),
          else: attachSteps(step.else, byLine),
        };
      default:
        return step;
    }
  });
}

/** Программа с комментариями шагов и подпрограмм. */
export function attachComments<T extends Step>(program: Program<T>, root: SyntaxNode): Program<T> {
  const byLine = commentsByLine(root);
  if (byLine.size === 0) return program;
  const subprograms = program.subprograms?.map((part) => {
    const withHeader = withComment(part, byLine);
    return { ...withHeader, body: attachSteps(withHeader.body, byLine) };
  });
  const body = attachSteps(program.body, byLine);
  return subprograms ? { body, subprograms } : { body };
}
