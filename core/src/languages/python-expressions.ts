import type { InputStep, OutputStep, PredefinedStep, ProcessStep } from "../structure.ts";
import { joinText, joinWith, type Text } from "../text.ts";
import { assignment, augmentedAssignment, expression, printArguments } from "./notation.ts";
import {
  standardCall,
  standardFunction,
  unwrapParentheses,
  type PythonBindings,
} from "./python-bindings.ts";
import { field, nodeKey, type SyntaxNode } from "./syntax-node.ts";

const operands = (node: SyntaxNode) =>
  node.namedChildren.filter((child) => child.type !== "comment");

const conversions = new Set(["int", "float", "str", "bool"]);

function* callsIn(root: SyntaxNode): Generator<SyntaxNode> {
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.type === "lambda") continue;
    if (node.type === "call") yield node;
    for (const child of node.namedChildren.toReversed()) pending.push(child);
  }
}

function compactInput(value: SyntaxNode, bindings: PythonBindings): boolean {
  const call = unwrapParentheses(value);
  const name = standardCall(call, bindings);
  if (name === "input") return true;
  if (typeof name !== "string") return false;
  const args = operands(field(call, "arguments"));
  const [first, second] = args;
  if (name === "map") {
    const converter = first && standardFunction(first, bindings);
    return (
      args.length === 2 &&
      typeof converter === "string" &&
      conversions.has(converter) &&
      second !== undefined &&
      compactInput(second, bindings)
    );
  }
  if (conversions.has(name))
    return args.length === 1 && first !== undefined && compactInput(first, bindings);
  const method = unwrapParentheses(field(call, "function"));
  return (
    method.type === "attribute" &&
    standardCall(field(method, "object"), bindings) === "input" &&
    args.every((arg) => arg.type === "string" || arg.type === "integer")
  );
}

/** Сохраняет поля дерева и текст выражения при замене аргументов ввода. */
function withChildren(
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
    endPosition: node.endPosition,
    hasError: node.hasError,
    isMissing: node.isMissing,
  };
}

function inputLabel(targets: readonly SyntaxNode[], bindings: PythonBindings): Text {
  const render = (node: SyntaxNode) => expression(node, bindings);
  const names = targets.flatMap((target) =>
    ["pattern_list", "tuple_pattern", "list_pattern"].includes(target.type)
      ? operands(target).map(render)
      : [render(target)],
  );
  return names.length ? joinText("Ввод ", joinWith(names, ", ")) : joinText("Ввод");
}

function inputDescription(
  targets: readonly SyntaxNode[],
  inputs: readonly SyntaxNode[],
  bindings: PythonBindings,
  fullAssignment?: SyntaxNode,
): Text {
  const prompts: Text[] = [];
  const hidden = new Set<string>();
  for (const input of inputs) {
    const args = field(input, "arguments");
    const [prompt] = operands(args);
    if (prompt && !callsIn(prompt).next().done) {
      prompts.push(joinText([{ kind: "break" }], "Приглашение: ", expression(prompt, bindings)));
      hidden.add(nodeKey(args));
    } else if (prompt?.type === "string" || prompt?.type === "concatenated_string") {
      hidden.add(nodeKey(args));
    }
  }
  function hidePrompts(part: SyntaxNode): SyntaxNode {
    if (hidden.has(nodeKey(part)))
      return {
        type: "argument_list",
        text: "()",
        children: [],
        namedChildren: [],
        startPosition: part.startPosition,
        endPosition: part.endPosition,
        hasError: false,
        isMissing: false,
        childForFieldName: () => null,
      };
    return withChildren(
      part,
      operands(part).map((child) => [child, hidePrompts(child)]),
    );
  }
  if (!fullAssignment) return joinText(inputLabel(targets, bindings), ...prompts);
  const formula = hidden.size ? hidePrompts(fullAssignment) : fullAssignment;
  const format = formula.type === "assignment" ? assignment : augmentedAssignment;
  return joinText("Ввод: ", format(formula, bindings), ...prompts);
}

function outputLabel(call: SyntaxNode, bindings: PythonBindings): Text {
  const args = printArguments(field(call, "arguments"), bindings);
  return args.length ? joinText("Вывод: ", joinWith(args, ", ")) : joinText("Вывод");
}

type ExpressionStep = InputStep | OutputStep | PredefinedStep | ProcessStep;

function assignmentStep(node: SyntaxNode, bindings: PythonBindings): ExpressionStep {
  const line = node.startPosition.row + 1;
  const targets = [field(node, "left")];
  let right = node.childForFieldName("right");
  while (right?.type === "assignment") {
    targets.push(field(right, "left"));
    right = right.childForFieldName("right");
  }
  const format = node.type === "assignment" ? assignment : augmentedAssignment;
  if (!right) return { kind: "process", line, text: format(node, bindings) };
  const inputs: SyntaxNode[] = [];
  let hasSubprogram = false;
  for (const call of callsIn(right)) {
    const name = standardCall(call, bindings);
    if (name === "input") inputs.push(call);
    else if (name === undefined) hasSubprogram = true;
  }
  if (inputs.length) {
    const short =
      node.type === "assignment" && inputs.length === 1 && compactInput(right, bindings);
    return {
      kind: "input",
      line,
      text: inputDescription(targets, inputs, bindings, short ? undefined : node),
    };
  }
  const outer = unwrapParentheses(right);
  if (node.type === "assignment" && standardCall(outer, bindings) === "print") {
    return { kind: "output", line, text: joinText("Вывод: ", format(node, bindings)) };
  }
  return { kind: hasSubprogram ? "predefined" : "process", line, text: format(node, bindings) };
}

export function expressionStatement(node: SyntaxNode, bindings: PythonBindings): ExpressionStep {
  const line = node.startPosition.row + 1;
  const [inner, ...rest] = operands(node);
  if (!inner || rest.length) return { kind: "process", line, text: expression(node, bindings) };
  if (inner.type === "assignment" || inner.type === "augmented_assignment")
    return assignmentStep(inner, bindings);
  const call = unwrapParentheses(inner);
  if (call.type === "call") {
    const name = standardCall(call, bindings);
    if (name === "print") return { kind: "output", line, text: outputLabel(call, bindings) };
    if (name === "input")
      return { kind: "input", line, text: inputDescription([], [call], bindings) };
    if (name === undefined) return { kind: "predefined", line, text: expression(inner, bindings) };
  }
  return { kind: "process", line, text: expression(inner, bindings) };
}
