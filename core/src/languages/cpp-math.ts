import { limits } from "../limits.ts";
import { joinText, type Text } from "../text.ts";
import type { CppMathBindings } from "./cpp-math-bindings.ts";
import { rewriteExpressionSource } from "./expression-source.ts";
import { formatMathCall } from "./math-notation.ts";
import { field, nodeKey, type SyntaxNode } from "./syntax-node.ts";

export type CppMath = (node: SyntaxNode) => Text | undefined;

const operators = new Map([
  ["*", "·"],
  ["%", "mod"],
  ["==", "="],
  ["!=", "≠"],
  ["<=", "≤"],
  [">=", "≥"],
]);

export function cppMathFormatter(bindings: CppMathBindings): CppMath {
  function call(node: SyntaxNode, depth: number): Text | undefined {
    const signatures = bindings.get(nodeKey(node));
    if (!signatures || depth > limits.depth) return undefined;
    const args = field(node, "arguments").namedChildren.filter(({ type }) => type !== "comment");
    if (args.some(({ type }) => type === "parameter_pack_expansion" || type === "initializer_list"))
      return undefined;
    return formatMathCall(
      signatures,
      args.map((value) => ({ value })),
      (value) => ({
        text: expression(value, depth + 1),
        parenthesized: value.type === "parenthesized_expression",
      }),
    );
  }

  function expression(node: SyntaxNode, depth: number): Text {
    if (depth > limits.depth) return joinText(node.text);
    switch (node.type) {
      case "binary_expression": {
        const operator = field(node, "operator").text;
        return joinText(
          expression(field(node, "left"), depth + 1),
          ` ${operators.get(operator) ?? operator} `,
          expression(field(node, "right"), depth + 1),
        );
      }
      case "parenthesized_expression": {
        const inside = node.namedChildren.find(({ type }) => type !== "comment");
        if (inside) return joinText("(", expression(inside, depth + 1), ")");
        break;
      }
    }
    return rewrite(node, depth) ?? joinText(node.text);
  }

  function rewrite(node: SyntaxNode, depth: number): Text | undefined {
    return rewriteExpressionSource(node, (part) => {
      if (part.type === "lambda_expression") return null;
      return part.type === "call_expression" ? call(part, depth) : undefined;
    });
  }

  return (node) => rewrite(node, 0);
}
