import { checkCodeLength, limitMessages, limits } from "../limits.ts";
import type { Diagnostic, Step } from "../structure.ts";
import { joinText } from "../text.ts";
import {
  addBlocks,
  LimitError,
  lineDiagnostic,
  lineOf,
  unsupportedStep,
  type ConversionResult,
} from "./conversion.ts";
import { collectCppComments, withCppComment, type CppComment } from "./cpp-comments.ts";
import { cppLabel, expressionStep, sourceText, withoutSemicolon } from "./cpp-expressions.ts";
import { cppMathFormatter, type CppMath } from "./cpp-math.ts";
import { collectCppMath } from "./cpp-math-bindings.ts";
import { elseLines, withRelatedLines } from "./related-lines.ts";
import { field, headerRange, rangeOf, type SyntaxNode } from "./syntax-node.ts";

/** Узлы без шага в схеме и без предупреждения: подключения, псевдонимы, комментарии. */
const ignoredTypes: ReadonlySet<string> = new Set([
  "comment",
  "preproc_include",
  "using_declaration",
  "alias_declaration",
  "namespace_alias_definition",
]);

interface Conversion {
  readonly functions: ReadonlySet<string>;
  readonly math: CppMath;
  readonly comments: Map<number, CppComment>;
  /** Класть текст комментариев в шаги (параметр `comments`); строки привязываются всегда. */
  readonly commentText: boolean;
  readonly warnings: Diagnostic[];
  readonly errors: Diagnostic[];
  blocks: number;
}

interface Scope {
  readonly functionLine: number;
  readonly loopLine?: number;
  readonly depth: number;
}

/** Первый дочерний узел, кроме комментария: значение `return`. */
const firstOperand = (node: SyntaxNode) =>
  node.namedChildren.find(({ type }) => type !== "comment");

function syntaxErrors(root: SyntaxNode): Diagnostic[] {
  const byLine = new Map<number, Diagnostic>();
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    const line = lineOf(node);
    if (node.isMissing) {
      byLine.set(line, lineDiagnostic(line, `не хватает «${node.type}»`));
    } else if (node.type === "ERROR" && !byLine.has(line)) {
      byLine.set(line, lineDiagnostic(line, "синтаксическая ошибка C++"));
    }
    if (node.hasError) {
      for (const child of node.children.toReversed()) {
        if (child.hasError || child.isMissing || child.type === "ERROR") pending.push(child);
      }
    }
  }
  return byLine.size > 0
    ? [...byLine.values()]
    : [lineDiagnostic(lineOf(root), "синтаксическая ошибка C++")];
}

function warnUnsupported(node: SyntaxNode, warnings: Diagnostic[]) {
  const firstLine = node.text.split("\n", 1)[0]?.trim() ?? "";
  const keyword = /^#?\w+/.exec(firstLine)?.[0] ?? node.type;
  return unsupportedStep(lineOf(node), keyword, firstLine, warnings);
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

function forHeader(node: SyntaxNode, math: CppMath) {
  if (node.type === "for_range_loop") {
    if (node.childForFieldName("initializer")) return undefined;
    const colon = node.children.findIndex(({ type }) => type === ":");
    const start = node.children.findIndex(({ type }) => type === "(");
    const target = node.children
      .slice(start + 1, colon)
      .filter(({ type }) => type !== "comment")
      .map(sourceText)
      .join(" ");
    const iterable = sourceText(field(node, "right"));
    return {
      target,
      iterable,
      text: joinText(target, " : ", cppLabel(field(node, "right"), math)),
    };
  }
  const condition = node.childForFieldName("condition");
  if (!condition || condition.type === "declaration") return undefined;
  const initialNode = node.childForFieldName("initializer");
  const initializer = withoutSemicolon(sourceText(initialNode));
  const update = node.childForFieldName("update");
  return {
    target: initializer,
    iterable: sourceText(condition),
    text: joinText(
      cppLabel(initialNode, math, true),
      "; ",
      cppLabel(condition, math),
      update ? "; " : ";",
      cppLabel(update, math),
    ),
  };
}

function branchOrLoop(node: SyntaxNode, scope: Scope, context: Conversion): Step | undefined {
  const line = lineOf(node);
  const nested = { ...scope, depth: scope.depth + 1 };
  switch (node.type) {
    case "if_statement": {
      const condition = conditionOf(node);
      if (!condition) break;
      const alternative = node.childForFieldName("alternative");
      const step: Step = {
        kind: "if",
        line,
        sourceRange: rangeOf(node, field(node, "condition")),
        condition: cppLabel(condition, context.math),
        then: statements(field(node, "consequence"), nested, context),
        else: statements(alternative, nested, context),
      };
      const elseToken = alternative?.children.find((child) => child.type === "else");
      const elseBranch = alternative?.children.find((child) => child.type !== "else");
      return withRelatedLines(step, elseLines(elseToken, elseBranch, ["if_statement"]));
    }
    case "while_statement": {
      const condition = conditionOf(node);
      if (!condition) break;
      return {
        kind: "while",
        line,
        sourceRange: rangeOf(node, field(node, "condition")),
        condition: cppLabel(condition, context.math),
        body: statements(field(node, "body"), { ...nested, loopLine: line }, context),
      };
    }
    case "for_range_loop":
    case "for_statement": {
      const header = forHeader(node, context.math);
      if (!header) break;
      const last =
        node.childForFieldName("update") ??
        node.childForFieldName("right") ??
        field(node, "condition");
      return {
        kind: "for",
        line,
        sourceRange: headerRange(node, ")", last),
        ...header,
        body: statements(field(node, "body"), { ...nested, loopLine: line }, context),
        else: [],
      };
    }
  }
  return undefined;
}

function statement(node: SyntaxNode, scope: Scope, context: Conversion): Step | undefined {
  const line = lineOf(node);
  switch (node.type) {
    case "continue_statement":
    case "break_statement": {
      const kind = node.type === "continue_statement" ? "continue" : "break";
      if (scope.loopLine === undefined) {
        context.errors.push(lineDiagnostic(line, `${kind} вне цикла`));
        return undefined;
      }
      return { kind, line, targetLine: scope.loopLine, text: [] };
    }
    case "return_statement":
      return {
        kind: "return",
        line,
        targetLine: scope.functionLine,
        text: cppLabel(firstOperand(node) ?? null, context.math),
      };
    case "expression_statement":
      return expressionStep(node, line, context.functions, context.math);
    case "declaration":
      if (isPrototype(node)) return undefined;
      if (
        ["class_specifier", "struct_specifier", "union_specifier", "enum_specifier"].includes(
          node.childForFieldName("type")?.type ?? "",
        )
      )
        break;
      return expressionStep(node, line, context.functions, context.math);
  }
  if (ignoredTypes.has(node.type)) return undefined;
  return branchOrLoop(node, scope, context) ?? warnUnsupported(node, context.warnings);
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
  const found = context.comments.get(line);
  context.comments.delete(line);
  const step = statement(node, scope, context);
  if (!step) return [];
  if (
    step.kind !== "break" &&
    step.kind !== "continue" &&
    (step.kind !== "return" || step.text.length > 0)
  ) {
    addBlocks(context, 1);
  }
  const ranged = { ...step, sourceRange: step.sourceRange ?? rangeOf(node) };
  return [withCppComment(ranged, found, context.commentText)];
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
): ConversionResult {
  const tooLong = checkCodeLength(root.text);
  if (tooLong) return { ok: false, errors: [{ message: tooLong }] };
  if (root.hasError) return { ok: false, errors: syntaxErrors(root) };

  const functions = [];
  const warnings: Diagnostic[] = [];
  for (const node of root.namedChildren) {
    const part = simpleFunction(node);
    if (part) functions.push(part);
    else if (!ignoredTypes.has(node.type) && !isPrototype(node)) {
      warnUnsupported(node, warnings);
    }
  }
  const mains = functions.filter(({ name }) => name === "main");
  const [main] = mains;
  if (!main) return { ok: false, errors: [{ message: "Требуется определение функции main" }] };
  if (mains.length > 1)
    return {
      ok: false,
      errors: [lineDiagnostic(main.line, "ожидается одно определение функции main")],
    };

  const conversion: Conversion = {
    functions: new Set(functions.map(({ name }) => name)),
    math: cppMathFormatter(collectCppMath(root)),
    comments: collectCppComments(root),
    commentText: options.comments === true,
    warnings,
    errors: [],
    blocks: 0,
  };
  try {
    // «Начало» и «Конец» каждой схемы.
    addBlocks(conversion, 2 * functions.length);
    const parts = functions.map(({ line, signature, body }) => {
      const found = conversion.comments.get(line);
      conversion.comments.delete(line);
      const comment = found && conversion.commentText ? found.text : undefined;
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
