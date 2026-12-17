// Связанные строки шага: строки кода вне его диапазона, которые к нему относятся (`else`, комментарии).
import type { SourceRange } from "../source-range.ts";
import { lineOf } from "./conversion.ts";
import type { SyntaxNode } from "./syntax-node.ts";

interface Related {
  readonly line: number;
  readonly sourceRange?: SourceRange;
  readonly relatedLines?: readonly number[];
}

/** Шаг с добавленными строками: по возрастанию, без повторов и без строк своего диапазона. */
export function withRelatedLines<T extends Related>(step: T, lines: readonly number[]): T {
  if (lines.length === 0) return step;
  const { startLine, endLine } = step.sourceRange ?? { startLine: step.line, endLine: step.line };
  const related = [...new Set([...(step.relatedLines ?? []), ...lines])]
    .filter((line) => line < startLine || line > endLine)
    .toSorted((left, right) => left - right);
  return related.length > 0 ? { ...step, relatedLines: related } : step;
}

/**
 * Строка ключевого слова `else`. Пусто, если `else` нет или ветка «нет» — `else if`
 * на той же строке: у вложенного ромба своя строка.
 */
export function elseLines(
  elseToken: SyntaxNode | undefined,
  alternative: SyntaxNode | null | undefined,
  ifTypes: readonly string[],
): readonly number[] {
  if (!elseToken) return [];
  const line = lineOf(elseToken);
  const elseIf = alternative && ifTypes.includes(alternative.type) && lineOf(alternative) === line;
  return elseIf ? [] : [line];
}
