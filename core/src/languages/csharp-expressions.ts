import { limitMessages, limits } from "../limits.ts";
import { joinText, type Text } from "../text.ts";
import { field, type SyntaxNode } from "./syntax-node.ts";

export const operands = (node: SyntaxNode): SyntaxNode[] =>
  node.namedChildren.filter((child) => child.type !== "comment");

const literals = new Set([
  "identifier",
  "integer_literal",
  "real_literal",
  "character_literal",
  "boolean_literal",
  "null_literal",
]);
const operators = new Map([
  ["==", "="],
  ["!=", "≠"],
  ["<=", "≤"],
  [">=", "≥"],
]);

export class CSharpLimitError extends Error {
  readonly line: number | undefined;

  constructor(message: string, line?: number) {
    super(message);
    this.line = line;
  }
}

/** Форматирует только выражения без скрытых вызовов и изменений состояния. */
export function expression(node: SyntaxNode, depth = 0): Text | undefined {
  if (depth > limits.depth) {
    throw new CSharpLimitError(limitMessages.depth, node.startPosition.row + 1);
  }
  if (literals.has(node.type)) return joinText(node.text);
  switch (node.type) {
    case "string_literal":
      if (operands(node).some((child) => child.type === "string_literal_encoding"))
        return undefined;
      return [{ kind: "quoted", text: node.text.slice(1, -1) }];
    case "binary_expression": {
      const left = expression(field(node, "left"), depth + 1);
      const right = expression(field(node, "right"), depth + 1);
      const operator = field(node, "operator").text;
      return left && right
        ? joinText(left, ` ${operators.get(operator) ?? operator} `, right)
        : undefined;
    }
    case "parenthesized_expression": {
      const [inner] = operands(node);
      const text = inner && expression(inner, depth + 1);
      return text && joinText("(", text, ")");
    }
    case "prefix_unary_expression": {
      const operator = node.children[0]?.type;
      const [operand] = operands(node);
      if (!operand || !operator || !["+", "-", "!", "~"].includes(operator)) return undefined;
      const text = expression(operand, depth + 1);
      // Пробел сохраняет два унарных знака, например `- -n`, отдельно от `--n`.
      const separator = operand.type === "prefix_unary_expression" ? " " : "";
      return text && joinText(operator, separator, text);
    }
    default:
      return undefined;
  }
}

function unwrap(node: SyntaxNode): SyntaxNode {
  let current = node;
  while (current.type === "parenthesized_expression") {
    const [inner] = operands(current);
    if (!inner) break;
    current = inner;
  }
  return current;
}

function callArguments(
  node: SyntaxNode,
  receiver: string,
  method: string,
): SyntaxNode[] | undefined {
  const call = unwrap(node);
  if (call.type !== "invocation_expression") return undefined;
  const callee = field(call, "function");
  if (callee.type !== "member_access_expression" || field(callee, "name").text !== method) {
    return undefined;
  }
  const target = field(callee, "expression");
  const qualifiedConsole =
    receiver === "Console" &&
    target.type === "member_access_expression" &&
    field(target, "expression").text === "System" &&
    field(target, "name").text === "Console";
  if (target.text !== receiver && !qualifiedConsole) return undefined;
  const args: SyntaxNode[] = [];
  for (const arg of operands(field(call, "arguments"))) {
    const [value] = operands(arg);
    if (
      arg.type !== "argument" ||
      !value ||
      arg.childForFieldName("name") ||
      arg.children.some((child) => ["ref", "out", "in"].includes(child.type))
    )
      return undefined;
    args.push(value);
  }
  return args;
}

export function readLine(node: SyntaxNode): boolean {
  return callArguments(node, "Console", "ReadLine")?.length === 0;
}

export function inputExpression(node: SyntaxNode): boolean {
  if (readLine(node)) return true;
  const args = callArguments(node, "int", "Parse");
  const [value] = args ?? [];
  return args?.length === 1 && value !== undefined && readLine(value);
}

export function outputText(node: SyntaxNode): Text | undefined {
  const args = callArguments(node, "Console", "WriteLine");
  if (args?.length === 0) return joinText("Вывод");
  const [value] = args ?? [];
  if (args?.length !== 1 || !value) return undefined;
  const label = expression(value);
  return label && joinText("Вывод: ", label);
}
