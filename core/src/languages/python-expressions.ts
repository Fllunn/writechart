import type { IfStep, Step } from "../structure.ts";
import { joinText, joinWith, type Text } from "../text.ts";
import { expression, printArguments } from "./notation.ts";
import { builtinCall, unwrapParentheses, type PythonBindings } from "./python-bindings.ts";
import { field, type SyntaxNode } from "./syntax-node.ts";

export interface ExpressionContext {
  readonly bindings: PythonBindings;
  readonly nextResult: () => string;
  readonly countBlock: () => void;
  readonly checkDepth: (depth: number) => void;
}

interface Evaluation {
  readonly value: SyntaxNode;
  readonly steps: readonly Step[];
}

const deferredExpressions = new Set([
  "lambda",
  "generator_expression",
  "list_comprehension",
  "set_comprehension",
  "dictionary_comprehension",
]);

const operands = (node: SyntaxNode) =>
  node.namedChildren.filter((child) => child.type !== "comment");
const lineOf = (node: SyntaxNode) => node.startPosition.row + 1;

function nodeKey({ type, startPosition: { row, column } }: SyntaxNode): string {
  return `${row}:${column}:${type}`;
}

/** Подставляет результат вызова, сохраняя поля дерева для форматтера выражений. */
export function withChildren(
  node: SyntaxNode,
  changes: readonly (readonly [SyntaxNode, SyntaxNode])[],
): SyntaxNode {
  const replacements = new Map(
    changes
      .filter(([original, value]) => original !== value)
      .map(([original, value]) => [nodeKey(original), value]),
  );
  if (replacements.size === 0) return node;

  const replace = (child: SyntaxNode) => replacements.get(nodeKey(child)) ?? child;
  const source = node.text;
  let text = "";
  let offset = 0;
  const children = node.children.map((child) => {
    const start = source.indexOf(child.text, offset);
    const value = replace(child);
    if (start >= 0) {
      text += source.slice(offset, start) + value.text;
      offset = start + child.text.length;
    }
    return value;
  });
  return {
    type: node.type,
    text: text + source.slice(offset),
    children,
    namedChildren: node.namedChildren.map(replace),
    childForFieldName: (name) => {
      const child = node.childForFieldName(name);
      return child && replace(child);
    },
    startPosition: node.startPosition,
    hasError: node.hasError,
    isMissing: node.isMissing,
  };
}

function resultNode(node: SyntaxNode, text: string): SyntaxNode {
  return {
    type: "identifier",
    text,
    children: [],
    namedChildren: [],
    childForFieldName: () => null,
    startPosition: node.startPosition,
    hasError: false,
    isMissing: false,
  };
}

export function outputText(call: SyntaxNode): Text {
  const args = printArguments(field(call, "arguments"));
  return args.length === 0 ? joinText("Вывод") : joinText("Вывод: ", joinWith(args, ", "));
}

export function hasSeparateCall(node: SyntaxNode, bindings: PythonBindings): boolean {
  const pending = [node];
  for (let current = pending.pop(); current; current = pending.pop()) {
    if (deferredExpressions.has(current.type)) continue;
    if (current.type === "call") {
      const builtin = builtinCall(current, bindings);
      if (builtin === undefined || builtin === "input" || builtin === "print") return true;
    }
    for (const child of current.namedChildren) pending.push(child);
  }
  return false;
}

function saveValue(name: string, value: SyntaxNode, context: ExpressionContext): Step {
  context.countBlock();
  return { kind: "process", line: lineOf(value), text: joinText(name, " = ", expression(value)) };
}

function decision(
  value: SyntaxNode,
  yes: readonly Step[],
  no: readonly Step[],
  context: ExpressionContext,
): IfStep {
  context.countBlock();
  return { kind: "if", line: lineOf(value), condition: expression(value), then: yes, else: no };
}

function lowerBoolean(node: SyntaxNode, context: ExpressionContext, depth: number): Evaluation {
  const left = lowerExpression(field(node, "left"), context, false, depth + 1);
  const right = lowerExpression(field(node, "right"), context, false, depth + 1);
  const name = context.nextResult();
  const value = resultNode(node, name);
  const branch = [...right.steps, saveValue(name, right.value, context)];
  const isAnd = field(node, "operator").type === "and";
  return {
    value,
    steps: [
      ...left.steps,
      saveValue(name, left.value, context),
      decision(value, isAnd ? branch : [], isAnd ? [] : branch, context),
    ],
  };
}

function lowerTernary(node: SyntaxNode, context: ExpressionContext, depth: number): Evaluation {
  const [yes, condition, no] = operands(node);
  if (!yes || !condition || !no) return { value: node, steps: [] };
  const name = context.nextResult();
  const branch = (part: SyntaxNode) => {
    const result = lowerExpression(part, context, false, depth + 1);
    return [...result.steps, saveValue(name, result.value, context)];
  };
  return {
    value: resultNode(node, name),
    steps: conditionSteps(condition, branch(yes), branch(no), context, depth + 1),
  };
}

function comparison(left: SyntaxNode, operator: SyntaxNode, right: SyntaxNode): SyntaxNode {
  return {
    ...resultNode(left, `${left.text} ${operator.text} ${right.text}`),
    type: "comparison_operator",
    children: [left, operator, right],
    namedChildren: [left, right],
  };
}

function lowerComparisonChain(
  node: SyntaxNode,
  parts: readonly SyntaxNode[],
  context: ExpressionContext,
  depth: number,
): Evaluation {
  const result = resultNode(node, context.nextResult());

  function compareAfter(previous: SyntaxNode, index: number): readonly Step[] {
    context.checkDepth(depth + index / 2);
    const operator = parts[index];
    const operand = parts[index + 1];
    if (!operator || !operand) throw new Error("ожидается пара сравниваемых выражений");
    const right = lowerExpression(operand, context, false, depth + 1);
    if (index + 2 >= parts.length) {
      return [
        ...right.steps,
        saveValue(result.text, comparison(previous, operator, right.value), context),
      ];
    }
    const next = resultNode(operand, context.nextResult());
    const otherwise = saveValue(result.text, resultNode(operand, "ложь"), context);
    return [
      ...right.steps,
      saveValue(next.text, right.value, context),
      decision(
        comparison(previous, operator, next),
        compareAfter(next, index + 2),
        [otherwise],
        context,
      ),
    ];
  }

  const first = lowerExpression(parts[0] ?? node, context, false, depth + 1);
  const initial = resultNode(first.value, context.nextResult());
  return {
    value: result,
    steps: [
      ...first.steps,
      saveValue(initial.text, first.value, context),
      ...compareAfter(initial, 1),
    ],
  };
}

export function lowerExpression(
  node: SyntaxNode,
  context: ExpressionContext,
  keepCall = false,
  depth = 0,
): Evaluation {
  if (!hasSeparateCall(node, context.bindings)) return { value: node, steps: [] };
  context.checkDepth(depth);
  if (node.type === "boolean_operator") return lowerBoolean(node, context, depth);
  if (node.type === "conditional_expression") return lowerTernary(node, context, depth);
  if (node.type === "comparison_operator") {
    const parts = node.children.filter((child) => child.type !== "comment");
    if (parts.length > 3) return lowerComparisonChain(node, parts, context, depth);
  }
  if (deferredExpressions.has(node.type)) return { value: node, steps: [] };

  const steps: Step[] = [];
  const children = operands(node).map((child) => {
    const preserve = keepCall && node.type === "parenthesized_expression";
    const lowered = lowerExpression(child, context, preserve, depth + 1);
    steps.push(...lowered.steps);
    return [child, lowered.value] as const;
  });
  const value = withChildren(node, children);
  if (node.type !== "call" || keepCall) return { value, steps };

  const builtin = builtinCall(node, context.bindings);
  if (builtin === "print") {
    context.countBlock();
    steps.push({ kind: "output", line: lineOf(node), text: outputText(value) });
    return { value: resultNode(node, "None"), steps };
  }
  if (builtin !== undefined && builtin !== "input") return { value, steps };
  const name = context.nextResult();
  context.countBlock();
  steps.push(
    builtin === "input"
      ? { kind: "input", line: lineOf(node), text: joinText("Ввод ", name) }
      : { kind: "predefined", line: lineOf(node), text: joinText(name, " = ", expression(value)) },
  );
  return { value: resultNode(node, name), steps };
}

export function conditionSteps(
  node: SyntaxNode,
  yes: readonly Step[],
  no: readonly Step[],
  context: ExpressionContext,
  depth = 0,
): readonly Step[] {
  context.checkDepth(depth);
  const test = unwrapParentheses(node);
  if (test.type === "boolean_operator" && hasSeparateCall(test, context.bindings)) {
    const right = conditionSteps(field(test, "right"), yes, no, context, depth + 1);
    const isAnd = field(test, "operator").type === "and";
    return conditionSteps(
      field(test, "left"),
      isAnd ? right : yes,
      isAnd ? no : right,
      context,
      depth + 1,
    );
  }
  const result = lowerExpression(node, context, false, depth);
  return [...result.steps, decision(result.value, yes, no, context)];
}
