import { checkCodeLength, limitMessages, limits } from "../limits.ts";
import type { Diagnostic, Program, Step } from "../structure.ts";
import { joinText } from "../text.ts";
import { collectCppComments } from "./cpp-comments.ts";
import { field, type SyntaxNode } from "./syntax-node.ts";

type CppResult =
  | { readonly ok: true; readonly program: Program; readonly warnings: readonly Diagnostic[] }
  | { readonly ok: false; readonly errors: readonly Diagnostic[] };

interface Conversion {
  readonly functions: ReadonlySet<string>;
  readonly comments: Map<number, string[]>;
  readonly warnings: Diagnostic[];
  readonly errors: Diagnostic[];
  blocks: number;
}

interface Scope {
  readonly functionLine: number;
  readonly loopLine?: number;
  readonly depth: number;
}

class LimitError extends Error {}

const lineOf = (node: SyntaxNode) => node.startPosition.row + 1;
const at = (line: number, message: string): Diagnostic => ({
  line,
  message: `Строка ${line}: ${message}`,
});
const spelling = (node: SyntaxNode | null) => node?.text.trim() ?? "";
const withoutSemicolon = (text: string) => text.replace(/;$/, "").trimEnd();
const content = (node: SyntaxNode) => node.namedChildren.find(({ type }) => type !== "comment");

function syntaxErrors(root: SyntaxNode): Diagnostic[] {
  const byLine = new Map<number, Diagnostic>();
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    const line = lineOf(node);
    if (node.isMissing) {
      byLine.set(line, at(line, `не хватает «${node.type}»`));
    } else if (node.type === "ERROR" && !byLine.has(line)) {
      byLine.set(line, at(line, "синтаксическая ошибка C++"));
    }
    if (node.hasError) {
      for (const child of node.children.toReversed()) {
        if (child.hasError || child.isMissing || child.type === "ERROR") pending.push(child);
      }
    }
  }
  return byLine.size > 0 ? [...byLine.values()] : [at(lineOf(root), "синтаксическая ошибка C++")];
}

function countBlocks(context: Conversion, count = 1): void {
  context.blocks += count;
  if (context.blocks > limits.blocks) throw new LimitError(limitMessages.blocks);
}

function warnUnsupported(node: SyntaxNode, warnings: Diagnostic[]) {
  const line = lineOf(node);
  const firstLine = node.text.split("\n", 1)[0]?.trim() ?? "";
  const keyword = /^#?\w+/.exec(firstLine)?.[0] ?? node.type;
  warnings.push(at(line, `${keyword} пока не поддерживается`));
  return { kind: "unsupported" as const, line, keyword, firstLine };
}

function streamName(node: SyntaxNode): string | undefined {
  if (node.type === "identifier") return node.text;
  if (node.type === "qualified_identifier" && node.childForFieldName("scope")?.text === "std") {
    return node.childForFieldName("name")?.text;
  }
  return undefined;
}

function stream(expression: SyntaxNode, line: number): Step | undefined {
  if (expression.type !== "binary_expression") return undefined;
  const operator = field(expression, "operator").type;
  if (operator !== "<<" && operator !== ">>") return undefined;
  const operands: string[] = [];
  let head = expression;
  while (head.type === "binary_expression" && field(head, "operator").type === operator) {
    operands.push(spelling(field(head, "right")));
    head = field(head, "left");
  }
  const name = streamName(head);
  const text = operands.reverse().join(", ");
  if (name === "cin" && operator === ">>")
    return { kind: "input", line, text: joinText("Ввод ", text) };
  if (name === "cout" && operator === "<<")
    return { kind: "output", line, text: joinText("Вывод ", text) };
  return undefined;
}

/** Прямой вызов известной функции, в том числе в правой части присваивания. */
function callsFunction(node: SyntaxNode, functions: ReadonlySet<string>): boolean {
  const pending = [node];
  for (let part = pending.pop(); part; part = pending.pop()) {
    if (part.type === "call_expression") {
      const callee = part.childForFieldName("function");
      if (callee?.type === "identifier" && functions.has(callee.text)) return true;
    }
    if (part.type === "lambda_expression") continue;
    for (const child of part.namedChildren) pending.push(child);
  }
  return false;
}

function operation(node: SyntaxNode, line: number, context: Conversion): Step {
  const expression = node.type === "expression_statement" ? content(node) : undefined;
  const io = expression && stream(expression, line);
  if (io) return io;
  return {
    kind: callsFunction(node, context.functions) ? "predefined" : "process",
    line,
    text: joinText(withoutSemicolon(spelling(node))),
  };
}

function conditionOf(node: SyntaxNode): SyntaxNode | null {
  const clause = field(node, "condition");
  if (
    clause.childForFieldName("initializer") ||
    node.children.some(({ type }) => type === "constexpr")
  ) {
    return null;
  }
  const value = clause.childForFieldName("value");
  return value?.type === "declaration" ? null : value;
}

function forHeader(node: SyntaxNode) {
  if (node.type === "for_range_loop") {
    if (node.childForFieldName("initializer")) return undefined;
    const colon = node.children.findIndex(({ type }) => type === ":");
    const start = node.children.findIndex(({ type }) => type === "(");
    const target = node.children
      .slice(start + 1, colon)
      .filter(({ type }) => type !== "comment")
      .map(spelling)
      .join(" ");
    const iterable = spelling(field(node, "right"));
    return { target, iterable, text: joinText(target, " : ", iterable) };
  }
  const condition = node.childForFieldName("condition");
  if (!condition || condition.type === "declaration") return undefined;
  const initializer = withoutSemicolon(spelling(node.childForFieldName("initializer")));
  const update = spelling(node.childForFieldName("update"));
  return {
    target: initializer,
    iterable: spelling(condition),
    text: joinText([initializer, spelling(condition), update].join("; ").trimEnd()),
  };
}

function statement(node: SyntaxNode, scope: Scope, context: Conversion): Step | undefined {
  const line = lineOf(node);
  const nested = { ...scope, depth: scope.depth + 1 };
  switch (node.type) {
    case "if_statement": {
      const condition = conditionOf(node);
      if (!condition) break;
      return {
        kind: "if",
        line,
        condition: joinText(spelling(condition)),
        then: statements(field(node, "consequence"), nested, context),
        else: statements(node.childForFieldName("alternative"), nested, context),
      };
    }
    case "while_statement": {
      const condition = conditionOf(node);
      if (!condition) break;
      return {
        kind: "while",
        line,
        condition: joinText(spelling(condition)),
        body: statements(field(node, "body"), { ...nested, loopLine: line }, context),
      };
    }
    case "for_range_loop":
    case "for_statement": {
      const header = forHeader(node);
      if (!header) break;
      return {
        kind: "for",
        line,
        ...header,
        body: statements(field(node, "body"), { ...nested, loopLine: line }, context),
        else: [],
      };
    }
    case "continue_statement":
    case "break_statement": {
      const kind = node.type === "continue_statement" ? "continue" : "break";
      if (scope.loopLine === undefined) {
        context.errors.push(at(line, `${kind} вне цикла`));
        return undefined;
      }
      return { kind, line, targetLine: scope.loopLine, text: [] };
    }
    case "return_statement":
      return {
        kind: "return",
        line,
        targetLine: scope.functionLine,
        text: joinText(content(node)?.text ?? ""),
      };
    case "expression_statement":
      return content(node) ? operation(node, line, context) : undefined;
    case "declaration":
      if (isPrototype(node)) return undefined;
      if (
        ["class_specifier", "struct_specifier", "union_specifier", "enum_specifier"].includes(
          node.childForFieldName("type")?.type ?? "",
        )
      )
        break;
      return operation(node, line, context);
    case "using_declaration":
    case "alias_declaration":
    case "preproc_include":
      return undefined;
  }
  return warnUnsupported(node, context.warnings);
}

function statements(node: SyntaxNode | null, scope: Scope, context: Conversion): Step[] {
  if (!node || node.type === "comment") return [];
  if (scope.depth > limits.depth) throw new LimitError(limitMessages.depth);
  if (node.type === "compound_statement" || node.type === "else_clause") {
    return node.namedChildren.flatMap((child) =>
      statements(
        child,
        child.type === "compound_statement" ? { ...scope, depth: scope.depth + 1 } : scope,
        context,
      ),
    );
  }
  const line = lineOf(node);
  const comment = context.comments.get(line);
  context.comments.delete(line);
  const step = statement(node, scope, context);
  if (!step) return [];
  if (
    step.kind !== "break" &&
    step.kind !== "continue" &&
    (step.kind !== "return" || step.text.length > 0)
  ) {
    countBlocks(context);
  }
  return [comment ? { ...step, comment } : step];
}

function isPrototype(node: SyntaxNode): boolean {
  return (
    node.type === "declaration" &&
    node.childForFieldName("declarator")?.type === "function_declarator"
  );
}

function simpleFunction(node: SyntaxNode) {
  if (node.type !== "function_definition") return undefined;
  const declarator = node.childForFieldName("declarator");
  if (declarator?.type !== "function_declarator") return undefined;
  const name = declarator.childForFieldName("declarator");
  const body = node.childForFieldName("body");
  if (name?.type !== "identifier" || body?.type !== "compound_statement") return undefined;
  return {
    name: name.text,
    line: lineOf(node),
    body,
    signature: node.text.slice(0, -body.text.length).trimEnd(),
  };
}

/** Дерево учебной программы C++ → общие шаги алгоритма. */
export function convertCpp(
  root: SyntaxNode,
  options: { readonly comments?: boolean } = {},
): CppResult {
  const tooLong = checkCodeLength(root.text);
  if (tooLong) return { ok: false, errors: [{ message: tooLong }] };
  if (root.hasError) return { ok: false, errors: syntaxErrors(root) };

  const functions = [];
  const warnings: Diagnostic[] = [];
  for (const node of root.namedChildren) {
    const part = simpleFunction(node);
    if (part) functions.push(part);
    else if (
      !["comment", "preproc_include", "using_declaration", "alias_declaration"].includes(
        node.type,
      ) &&
      !isPrototype(node)
    ) {
      warnUnsupported(node, warnings);
    }
  }
  const mains = functions.filter(({ name }) => name === "main");
  const [main] = mains;
  if (!main) return { ok: false, errors: [{ message: "Требуется определение функции main" }] };
  if (mains.length > 1)
    return { ok: false, errors: [at(main.line, "ожидается одно определение функции main")] };

  const conversion: Conversion = {
    functions: new Set(functions.map(({ name }) => name)),
    comments: options.comments ? collectCppComments(root) : new Map(),
    warnings,
    errors: [],
    blocks: 0,
  };
  try {
    countBlocks(conversion, 2 * functions.length);
    const parts = functions.map(({ line, signature, body }) => {
      const comment = conversion.comments.get(line);
      conversion.comments.delete(line);
      return {
        line,
        signature,
        ...(comment ? { comment } : {}),
        body: statements(body, { functionLine: line, depth: 0 }, conversion),
      };
    });
    if (conversion.errors.length > 0) return { ok: false, errors: conversion.errors };
    const mainIndex = functions.indexOf(main);
    const [entry] = parts.splice(mainIndex, 1);
    if (!entry) throw new Error("Не найдено тело main");
    const { line, body, comment } = entry;
    const program = { line, body, ...(comment ? { comment } : {}), subprograms: parts };
    return { ok: true, program, warnings: warnings.sort((a, b) => (a.line ?? 0) - (b.line ?? 0)) };
  } catch (error) {
    if (error instanceof LimitError) return { ok: false, errors: [{ message: error.message }] };
    throw error;
  }
}
