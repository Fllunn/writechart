import type { SourceRange } from "../source-range.ts";

/**
 * Узел дерева разбора — то, что ядро берёт у парсера. Узел `web-tree-sitter`
 * подходит по структуре, но ядро от tree-sitter не зависит: дерево даёт вызывающий.
 */
export interface SyntaxNode {
  readonly type: string;
  readonly text: string;
  readonly children: readonly SyntaxNode[];
  readonly namedChildren: readonly SyntaxNode[];
  childForFieldName(fieldName: string): SyntaxNode | null;
  /** Строка и столбец, с 0. */
  readonly startPosition: { readonly row: number; readonly column: number };
  /** Строка и столбец сразу за узлом, с 0. */
  readonly endPosition: { readonly row: number; readonly column: number };
  /** Узел вставлен парсером на месте пропущенного символа. */
  readonly isMissing: boolean;
  /** В поддереве есть ошибка разбора. */
  readonly hasError: boolean;
}

export function nodeKey({ type, startPosition: start, endPosition: end }: SyntaxNode): string {
  return `${start.row}:${start.column}:${end.row}:${end.column}:${type}`;
}

export function field(node: SyntaxNode, name: string): SyntaxNode {
  const child = node.childForFieldName(name);
  if (!child) throw new Error(`У узла ${node.type} нет поля ${name}`);
  return child;
}

/** Последняя позиция парсера исключающая. На границе строки она указывает за фрагмент. */
export function rangeOf(
  first: Pick<SyntaxNode, "startPosition" | "endPosition">,
  last: Pick<SyntaxNode, "endPosition"> = first,
): SourceRange {
  const startLine = first.startPosition.row + 1;
  const { row, column } = last.endPosition;
  return { startLine, endLine: Math.max(startLine, row + Number(column > 0)) };
}

/** Граница управляющего заголовка задаётся его последним токеном в грамматике. */
export function headerRange(node: SyntaxNode, token: string, fallback: SyntaxNode): SourceRange {
  return rangeOf(node, node.children.findLast((child) => child.type === token) ?? fallback);
}
