import type { Diagnostic } from "../structure.ts";
import { lineDiagnostic, lineOf } from "./conversion.ts";
import { operands } from "./csharp-expressions.ts";
import type { SyntaxNode } from "./syntax-node.ts";

const statementWithoutSemicolon = new Set([
  "assignment_expression",
  "invocation_expression",
  "postfix_unary_expression",
  "prefix_unary_expression",
  "variable_declaration",
]);

/** После пропуска «;» перед «}» парсер может прочитать тело как инициализатор. */
function recoveredStatementEnd(node: SyntaxNode): number | undefined {
  const last = operands(node).at(-1);
  if (!last) return undefined;
  const candidate = last.type === "initializer_expression" ? operands(last).at(-1) : last;
  if (
    (node.type === "initializer_expression" ||
      last.type === "initializer_expression" ||
      node.children.length === 1) &&
    candidate &&
    statementWithoutSemicolon.has(candidate.type)
  ) {
    return candidate.endPosition.row + 1;
  }
  return undefined;
}

export function syntaxErrors(root: SyntaxNode): Diagnostic[] {
  const byLine = new Map<number, string>();
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.isMissing) {
      byLine.set(lineOf(node), `не хватает «${node.type}»`);
    } else if (node.type === "ERROR") {
      const missingSemicolonLine = recoveredStatementEnd(node);
      if (missingSemicolonLine !== undefined) {
        byLine.set(missingSemicolonLine, "не хватает «;»");
      } else if (!byLine.has(lineOf(node))) {
        byLine.set(lineOf(node), "ошибка в коде C#");
      }
    } else if (node.hasError) {
      const children = node.children;
      for (const [index, child] of children.entries()) {
        const previous = children[index - 1];
        // Без «;» следующий вызов может оказаться частью предыдущего выражения.
        if (
          child.type === "ERROR" &&
          previous &&
          ["invocation_expression", "member_access_expression"].includes(node.type) &&
          previous.endPosition.row < child.startPosition.row &&
          /^\p{ID_Start}[\p{ID_Continue}]*$/u.test(child.text)
        ) {
          const end = previous.type === "initializer_expression" && recoveredStatementEnd(previous);
          byLine.set(end || previous.endPosition.row + 1, "не хватает «;»");
        } else if (child.hasError || child.isMissing || child.type === "ERROR") {
          pending.push(child);
        }
      }
    }
  }
  return byLine.size > 0
    ? [...byLine]
        .sort(([left], [right]) => left - right)
        .map(([line, message]) => lineDiagnostic(line, message))
    : [{ message: "Ошибка в коде C#" }];
}
