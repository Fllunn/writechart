// Общее для конвертеров языков: результат, диагностика по строке, лимит числа блоков.
import { limitMessages, limits } from "../limits.ts";
import type { Diagnostic, Program, Step, UnsupportedStep } from "../structure.ts";
import type { SyntaxNode } from "./syntax-node.ts";

/** Результат конвертера: структура программы с предупреждениями или ошибки. */
export type ConversionResult<T extends Step = Step> =
  | { readonly ok: true; readonly program: Program<T>; readonly warnings: readonly Diagnostic[] }
  | { readonly ok: false; readonly errors: readonly Diagnostic[] };

/** Превышен лимит размера: конвертер прерывает обход и возвращает одно сообщение. */
export class LimitError extends Error {}

/** Строка узла в коде, с 1. */
export const lineOf = (node: SyntaxNode) => node.startPosition.row + 1;

/** Диагностика с номером строки в начале текста. */
export const lineDiagnostic = (line: number, message: string): Diagnostic => ({
  line,
  message: `Строка ${line}: ${message}`,
});

/** Добавить блоки к счётчику; больше лимита — `LimitError`. */
export function addBlocks(counter: { blocks: number }, count: number): void {
  counter.blocks += count;
  if (counter.blocks > limits.blocks) throw new LimitError(limitMessages.blocks);
}

/** Заглушка неподдерживаемой конструкции и предупреждение о ней. */
export function unsupportedStep(
  line: number,
  keyword: string,
  firstLine: string,
  warnings: Diagnostic[],
): UnsupportedStep {
  warnings.push(lineDiagnostic(line, `${keyword} пока не поддерживается`));
  return { kind: "unsupported", line, keyword, firstLine };
}

/** Узлы комментариев в порядке исходника. */
export function commentNodes(root: SyntaxNode): SyntaxNode[] {
  const comments: SyntaxNode[] = [];
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.type === "comment") comments.push(node);
    else for (const child of node.namedChildren.toReversed()) pending.push(child);
  }
  return comments;
}
