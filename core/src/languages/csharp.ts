import { mainBody, inspectDeclarations } from "./csharp-entry.ts";
import { checkCodeLength, limitMessages, limits } from "../limits.ts";
import type { Diagnostic, Step } from "../structure.ts";
import { joinText } from "../text.ts";
import { CSharpLimitError, expression, operands } from "./csharp-expressions.ts";
import { collectCSharpMath } from "./csharp-math-bindings.ts";
import { lineDiagnostic as at, lineOf, type ConversionResult } from "./conversion.ts";
import { syntaxErrors } from "./csharp-diagnostics.ts";
import { elseLines, withRelatedLines } from "./related-lines.ts";
import { field, headerRange, rangeOf, type SyntaxNode } from "./syntax-node.ts";

import { expressionStep, localSteps, unsupported, type Bindings } from "./csharp-statements.ts";
import { collectCppComments, withCppComment, takeComment } from "./cpp-comments.ts";
import { switchStep } from "./switch.ts";

const skipped = new Set(["comment", "empty_statement"]);
interface Context {
  hasReturn: boolean;
  warnings: Diagnostic[];
  math: Bindings;
  comments: ReturnType<typeof collectCppComments>;
  visible: boolean;
  blocks: number;
}
interface Scope {
  depth: number;
  loop?: number;
  entry: number;
}
function count(context: Context, amount: number, node: SyntaxNode) {
  context.blocks += amount;
  if (context.blocks > limits.blocks)
    throw new CSharpLimitError(limitMessages.blocks, lineOf(node));
}

function statements(nodes: readonly SyntaxNode[], scope: Scope, context: Context): Step[] {
  if (scope.depth > limits.depth)
    throw new CSharpLimitError(limitMessages.depth, nodes[0] && lineOf(nodes[0]));
  return nodes.flatMap((node) => {
    if (skipped.has(node.type) || node.type === "local_function_statement") return [];
    if (node.type === "block")
      return statements(operands(node), { ...scope, depth: scope.depth + 1 }, context);
    const line = lineOf(node);
    const found = context.comments.get(line);
    context.comments.delete(line);
    const steps =
      node.type === "local_declaration_statement"
        ? localSteps(node, context.warnings, context.math)
        : [statement(node, scope, context) ?? unsupported(node, context.warnings)];
    count(context, steps.length, node);
    return steps.map((step, index) =>
      withCppComment(
        { ...step, sourceRange: step.sourceRange ?? rangeOf(node) },
        index === 0 ? found : undefined,
        context.visible,
      ),
    );
  });
}

function loopHeader(node: SyntaxNode) {
  const close = node.children.findLastIndex((child) => child.type === ")");
  const open = node.children.findIndex((child) => child.type === "(");
  const header = node.children.slice(open + 1, close).filter((child) => child.type !== "comment");
  const text = header
    .map((child) => child.text)
    .join(" ")
    .replaceAll(" ;", ";");
  return {
    target: node.childForFieldName("left")?.text ?? text.split("=")[0]?.trim() ?? "",
    iterable: text,
    text: joinText(text),
  };
}
function statement(node: SyntaxNode, scope: Scope, context: Context): Step | undefined {
  const line = lineOf(node);
  const { math } = context;
  const nested = { ...scope, depth: scope.depth + 1 };
  function body(part: SyntaxNode, loop = false) {
    return statements(
      part.type === "block" ? operands(part) : [part],
      loop ? { ...nested, loop: line } : nested,
      context,
    );
  }
  switch (node.type) {
    case "expression_statement":
      return expressionStep(node, math);
    case "return_statement": {
      context.hasReturn = true;
      const [value] = operands(node);
      const text = value ? (expression(value, math) ?? joinText(value.text)) : [];
      return { kind: "return", line, targetLine: scope.entry, text };
    }
    case "break_statement":
    case "continue_statement":
      return scope.loop === undefined
        ? undefined
        : {
            kind: node.type === "break_statement" ? "break" : "continue",
            line,
            targetLine: scope.loop,
            text: [],
          };
    case "switch_statement": {
      const selection = switchStep(
        node,
        field(node, "value"),
        context.comments,
        context.visible,
        (parts) => statements(parts, nested, context),
      );
      if (selection?.kind === "case") count(context, selection.arms.length - 1, node);
      return selection;
    }
    case "foreach_statement":
    case "for_statement": {
      return {
        kind: "for",
        line,
        ...loopHeader(node),
        sourceRange: headerRange(node, ")", node),
        body: body(field(node, "body"), true),
        else: [],
      };
    }
    case "do_statement":
    case "if_statement":
    case "while_statement": {
      return conditional(node, math, body);
    }
    default:
      return undefined;
  }
}

function subprogram(method: SyntaxNode, context: Context) {
  const line = lineOf(method);
  const header = takeComment(context.comments, line, context.visible);
  const signature = field(method, "name").text + field(method, "parameters").text;
  const block = field(method, "body");
  const scope = { entry: line, depth: 0 };
  count(context, 2, method);
  if (block.type === "block")
    return { ...header, signature, body: statements(operands(block), scope, context) };
  const value = operands(block)[0];
  count(context, 1, method);
  const step: Step = {
    kind: "return",
    line,
    targetLine: line,
    text: value ? (expression(value, context.math) ?? joinText(value.text)) : [],
  };
  return { ...header, signature, body: [step] };
}

export function convertCSharp(root: SyntaxNode, visible = false): ConversionResult {
  const tooLong = checkCodeLength(root.text);
  if (tooLong) return { ok: false, errors: [{ message: tooLong }] };
  if (root.hasError) return { ok: false, errors: syntaxErrors(root) };

  const { methods, warnings, helpers } = inspectDeclarations(root);
  const topLevel = operands(root).flatMap((node) => {
    if (node.type === "global_statement") return operands(node);
    return node.type.startsWith("preproc_if") ? [node] : [];
  });
  let nodes = topLevel;
  let mainLine: number | undefined;
  if (topLevel.length === 0 && operands(root).length > 0) {
    const [method] = methods;
    const body = methods.length === 1 && method ? mainBody(method) : undefined;
    if (!body) {
      const message =
        methods.length > 1
          ? "Найдено несколько методов Main. Оставьте одну точку входа C#"
          : "Нужны инструкции верхнего уровня или один метод static void Main() с телом";
      return { ok: false, errors: [method ? at(lineOf(method), message) : { message }] };
    }
    mainLine = lineOf(method);
    nodes = operands(body);
  }
  try {
    collectLocalFunctions(nodes, helpers);
    const names = new Set(helpers.map((method) => field(method, "name").text));
    const math = Object.assign(new Map(collectCSharpMath(root)), { helpers: names });
    const context = {
      hasReturn: false,
      math,
      warnings,
      blocks: 2,
      visible,
      comments: collectCppComments(root),
    };
    const entry = mainLine ?? 1;
    const main =
      mainLine !== undefined && context.comments.has(entry)
        ? takeComment(context.comments, entry, visible)
        : undefined;
    const body = statements(nodes, { entry, depth: 0 }, context);
    const hasMainReturn = context.hasReturn;
    const subprograms = helpers.map((method) => subprogram(method, context));
    return {
      ok: true,
      program: {
        body,
        ...(main ?? (hasMainReturn ? { line: entry } : {})),
        ...(subprograms.length ? { subprograms } : {}),
      },
      warnings,
    };
  } catch (error) {
    if (!(error instanceof CSharpLimitError)) throw error;
    const diagnostic =
      error.line === undefined ? { message: error.message } : at(error.line, error.message);
    return { ok: false, errors: [diagnostic] };
  }
}

function conditional(
  node: SyntaxNode,
  math: Bindings,
  body: (node: SyntaxNode, loop?: boolean) => Step[],
): Step | undefined {
  const line = lineOf(node);
  const test = field(node, "condition");
  const condition = expression(test, math);
  if (!condition) return undefined;
  const sourceRange = headerRange(node, ")", test);
  if (node.type === "do_statement")
    return {
      kind: "repeat",
      line,
      condition: joinText("¬(", condition, ")"),
      sourceRange: rangeOf(test),
      body: body(field(node, "body"), true),
    };
  if (node.type === "while_statement")
    return {
      kind: "while",
      line,
      sourceRange,
      condition,
      body: body(field(node, "body"), true),
    };
  const alternative = node.childForFieldName("alternative");
  const step: Step = {
    kind: "if",
    line,
    condition,
    sourceRange,
    then: body(field(node, "consequence")),
    else: alternative ? body(alternative) : [],
  };
  return withRelatedLines(
    step,
    elseLines(
      node.children.find((child) => child.type === "else"),
      alternative,
      ["if_statement"],
    ),
  );
}

function collectLocalFunctions(nodes: SyntaxNode[], helpers: SyntaxNode[]) {
  const pending = [...nodes, ...helpers].reverse();
  for (let part = pending.pop(); part; part = pending.pop()) {
    if (part.type === "local_function_statement" && part.childForFieldName("body"))
      helpers.push(part);
    if (part.type !== "lambda_expression" && part.type !== "anonymous_method_expression")
      pending.push(...operands(part).reverse());
  }
}
