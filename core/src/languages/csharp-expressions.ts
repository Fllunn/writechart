import { limitMessages, limits } from "../limits.ts";
import { joinText, type Text } from "../text.ts";
import type { CSharpMathBindings } from "./csharp-math-bindings.ts";
import { rewriteExpressionSource } from "./expression-source.ts";
import { formatMathCall, type MathArgument } from "./math-notation.ts";
import { field, nodeKey, type SyntaxNode } from "./syntax-node.ts";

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

export function standardMathText(
  node: SyntaxNode,
  bindings: CSharpMathBindings,
  depth = 0,
): Text | undefined {
  const signatures = bindings.get(nodeKey(node));
  if (!signatures || depth > limits.depth) return undefined;
  const args: MathArgument<SyntaxNode>[] = [];
  for (const arg of operands(field(node, "arguments"))) {
    const value = operands(arg).at(-1);
    if (
      arg.type !== "argument" ||
      !value ||
      arg.children.some(({ type }) => type === "ref" || type === "out" || type === "in")
    )
      return undefined;
    const name = arg.childForFieldName("name");
    args.push(name ? { name: name.text.replace(/^@/, ""), value } : { value });
  }
  return formatMathCall(signatures, args, (value) => ({
    text: expression(value, bindings, depth + 1) ?? joinText(value.text),
    parenthesized: value.type === "parenthesized_expression",
  }));
}

function mathInSource(node: SyntaxNode, bindings: CSharpMathBindings, depth: number) {
  return rewriteExpressionSource(node, (part) => {
    if (part.type === "lambda_expression" || part.type === "anonymous_method_expression")
      return null;
    return part.type === "invocation_expression"
      ? standardMathText(part, bindings, depth)
      : undefined;
  });
}

function arrayExpression(node: SyntaxNode) {
  switch (node.type) {
    case "array_creation_expression":
    case "implicit_array_creation_expression":
    case "initializer_expression":
    case "collection_expression":
    case "element_access_expression":
      return true;
    case "member_access_expression":
      return field(node, "name").text === "Length";
    default:
      return false;
  }
}

/** Форматирует поддерживаемые выражения и распознанные математические вызовы. */
export function expression(
  node: SyntaxNode,
  bindings: CSharpMathBindings,
  depth = 0,
): Text | undefined {
  if (depth > limits.depth) {
    throw new CSharpLimitError(limitMessages.depth, node.startPosition.row + 1);
  }
  if (literals.has(node.type) || arrayExpression(node)) return joinText(node.text);
  if (node.type === "invocation_expression" && bindings.helpers?.has(field(node, "function").text))
    return joinText(node.text);
  switch (node.type) {
    case "string_literal":
      if (operands(node).some((child) => child.type === "string_literal_encoding"))
        return undefined;
      return [{ kind: "quoted", text: node.text.slice(1, -1) }];
    case "binary_expression": {
      const left = expression(field(node, "left"), bindings, depth + 1);
      const right = expression(field(node, "right"), bindings, depth + 1);
      const operator = field(node, "operator").text;
      return left && right
        ? joinText(left, ` ${operators.get(operator) ?? operator} `, right)
        : mathInSource(node, bindings, depth);
    }
    case "parenthesized_expression": {
      const [inner] = operands(node);
      const text = inner && expression(inner, bindings, depth + 1);
      return text && joinText("(", text, ")");
    }
    case "prefix_unary_expression": {
      return unary(node, bindings, depth);
    }
    default:
      return mathInSource(node, bindings, depth);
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
  const args =
    callArguments(node, "int", "Parse") ??
    callArguments(node, "double", "Parse") ??
    callArguments(node, "float", "Parse") ??
    callArguments(node, "long", "Parse");
  const [value] = args ?? [];
  return args?.length === 1 && value !== undefined && readLine(value);
}

export function outputText(node: SyntaxNode, bindings: CSharpMathBindings): Text | undefined {
  const args =
    callArguments(node, "Console", "WriteLine") ?? callArguments(node, "Console", "Write");
  if (args?.length === 0) return joinText("Вывод");
  const [value] = args ?? [];
  if (args?.length !== 1 || !value) return undefined;
  const label = expression(value, bindings);
  return label && joinText("Вывод: ", label);
}

function unary(node: SyntaxNode, bindings: CSharpMathBindings, depth: number): Text | undefined {
  const operator = node.children[0]?.type;
  const [operand] = operands(node);
  if (!operand || !operator || !["+", "-", "!", "~"].includes(operator)) return undefined;
  const text = expression(operand, bindings, depth + 1);
  // Пробел сохраняет два унарных знака, например `- -n`, отдельно от `--n`.
  const separator = operand.type === "prefix_unary_expression" ? " " : "";
  return text && joinText(operator, separator, text);
}
