// Дерево разбора Python (tree-sitter-python) → структура программы.
import { checkCodeLength, limitMessages, limits } from "../limits.ts";
import type {
  CaseStep,
  Diagnostic,
  ForStep,
  RepeatStep,
  Step,
  Subprogram,
  TransferStep,
} from "../structure.ts";
import { joinText, type Text } from "../text.ts";
import { expression, mathInSource } from "./notation.ts";
import { attachComments } from "./python-comments.ts";
import {
  standardCall,
  collectBindings,
  type PythonBindings,
  unwrapParentheses,
} from "./python-bindings.ts";
import { expressionStatement } from "./python-expressions.ts";
import { withRelatedLines } from "./related-lines.ts";
import {
  LimitError,
  lineDiagnostic,
  lineOf,
  unsupportedStep,
  type ConversionResult,
} from "./conversion.ts";
import { field, headerRange, rangeOf, type SyntaxNode } from "./syntax-node.ts";

type PythonStep = Exclude<Step, RepeatStep>;

export type PythonResult = ConversionResult<PythonStep>;

/** Не шаги алгоритма: в схему не попадают, предупреждений не дают (design, решение 8). */
const skipped = new Set([
  "comment",
  "import_statement",
  "import_from_statement",
  "future_import_statement",
  "pass_statement",
]);

const keywords: Readonly<Record<string, string>> = {
  class_definition: "class",
  decorated_definition: "def",
  try_statement: "try",
  with_statement: "with",
  match_statement: "match",
};

const transferKinds = new Map<string, TransferStep["kind"]>([
  ["break_statement", "break"],
  ["continue_statement", "continue"],
  ["return_statement", "return"],
]);

/** Слова составных конструкций: без `:` после них tree-sitter даёт только `ERROR` (design, решение 7). */
const compoundKeywords = new Set([
  "if",
  "elif",
  "else",
  "while",
  "for",
  "def",
  "class",
  "try",
  "except",
  "finally",
  "with",
]);

interface Context {
  readonly warnings: Diagnostic[];
  readonly subprograms: Subprogram[];
  readonly transferTargets: ReadonlyMap<string, number>;
  readonly bindings: PythonBindings;
  blocks: number;
}

const firstLine = (node: SyntaxNode): string => (node.text.split("\n")[0] ?? "").trim();
const locationKey = ({ startPosition: { row, column } }: SyntaxNode): string => `${row}:${column}`;
const isAsync = (node: SyntaxNode) => node.children.some((child) => child.type === "async");

function unsupported(node: SyntaxNode, keyword: string, context: Context): PythonStep {
  return {
    ...unsupportedStep(lineOf(node), keyword, firstLine(node), context.warnings),
    sourceRange: rangeOf(node),
  };
}

function countBlocks(context: Context, count = 1): void {
  context.blocks += count;
  if (context.blocks + 2 > limits.blocks) throw new LimitError(limitMessages.blocks);
}

function ifStatement(node: SyntaxNode, depth: number, context: Context): readonly PythonStep[] {
  const alternatives = node.children.filter(
    (child) => child.type === "elif_clause" || child.type === "else_clause",
  );
  const decision = (clause: SyntaxNode, yes: readonly Step[], no: readonly Step[]): PythonStep => {
    countBlocks(context);
    const condition = field(clause, "condition");
    return {
      kind: "if",
      line: lineOf(clause),
      sourceRange: headerRange(clause, ":", condition),
      condition: expression(condition, context.bindings),
      then: yes,
      else: no,
    };
  };
  const then = block(field(node, "consequence"), depth + 1, context);
  let otherwise: readonly PythonStep[] = [];
  // Строка `else` относится к ромбу последнего условия перед ней: `if` или последнему `elif`.
  let related: readonly number[] = [];
  for (const clause of alternatives.toReversed()) {
    if (clause.type === "else_clause") {
      otherwise = block(field(clause, "body"), depth + 1, context);
      related = [lineOf(clause)];
    } else {
      const consequence = block(field(clause, "consequence"), depth + 1, context);
      otherwise = [withRelatedLines(decision(clause, consequence, otherwise), related)];
      related = [];
    }
  }
  return [withRelatedLines(decision(node, then, otherwise), related)];
}

const integerLiteral = /^(?:[0-9]+|0x[0-9a-f]+|0o[0-7]+|0b[01]+)$/i;

function readInteger(node: SyntaxNode): bigint | undefined {
  let sign = 1n;
  let current = unwrapParentheses(node);
  while (current.type === "unary_operator") {
    const operator = field(current, "operator").text;
    if (operator !== "+" && operator !== "-") return undefined;
    if (operator === "-") sign = -sign;
    current = unwrapParentheses(field(current, "argument"));
  }
  if (current.type !== "integer") return undefined;
  const digits = current.text.replaceAll("_", "");
  return integerLiteral.test(digits) ? sign * BigInt(digits) : undefined;
}

/** Целое в подписи диапазона: минус — знак U+2212, как в `n − 1`. */
const signed = (value: bigint): string => (value < 0n ? `−${-value}` : String(value));

/** `выражение ± число` в подписи: `n + 0` → `n`, `n + -2` → `n − 2`. */
function offsetText(label: Text, offset: bigint): Text {
  if (offset === 0n) return label;
  return joinText(label, offset > 0n ? " + " : " − ", String(offset > 0n ? offset : -offset));
}

/** Включительная верхняя граница `stop − 1`. Целое слагаемое `n ± k` сворачивается: `n + 1` → `n`, `n - 1` → `n − 2`. */
function inclusiveStop(stop: SyntaxNode, bindings: PythonBindings): Text {
  const value = readInteger(stop);
  if (value !== undefined) return joinText(signed(value - 1n));
  const bound = unwrapParentheses(stop);
  if (bound.type === "binary_operator") {
    const operator = field(bound, "operator").text;
    const addend = readInteger(field(bound, "right"));
    if (addend !== undefined && (operator === "+" || operator === "-")) {
      const offset = (operator === "+" ? addend : -addend) - 1n;
      return offsetText(expression(field(bound, "left"), bindings), offset);
    }
  }
  const label = expression(bound, bindings);
  return ["identifier", "call", "attribute", "subscript"].includes(bound.type)
    ? offsetText(label, -1n)
    : offsetText(joinText("(", label, ")"), -1n);
}

function rangeHeading(
  target: string,
  iterable: SyntaxNode,
  bindings: PythonBindings,
): Text | undefined {
  const call = unwrapParentheses(iterable);
  if (standardCall(call, bindings) !== "range") return undefined;
  const argumentsNode = field(call, "arguments");
  if (argumentsNode.type !== "argument_list") return undefined;
  const args = argumentsNode.namedChildren.filter((child) => child.type !== "comment");
  const [first, second, third] = args;
  if (!first || args.length > 3) return undefined;
  if (!third) {
    if (
      args.some((arg) => ["list_splat", "dictionary_splat", "keyword_argument"].includes(arg.type))
    )
      return undefined;
    const startValue = readInteger(first);
    const start = !second
      ? "0"
      : startValue === undefined
        ? expression(first, bindings)
        : signed(startValue);
    return joinText(target, " от ", start, " до ", inclusiveStop(second ?? first, bindings));
  }
  const [start, stop, step] = args.map(readInteger);
  if (start === undefined || stop === undefined || step === undefined || step === 0n) {
    return undefined;
  }

  const forward = step > 0n;
  const distance = forward ? stop - start : start - stop;
  if (distance <= 0n) return undefined;
  const last = start + ((distance - 1n) / (forward ? step : -step)) * step;
  return joinText(`${target} от ${signed(start)} до ${signed(last)}, шаг ${signed(step)}`);
}

function forStatement(node: SyntaxNode, depth: number, context: Context): ForStep {
  const line = lineOf(node);
  const target = field(node, "left").text;
  const iterable = field(node, "right");
  const alternative = node.childForFieldName("alternative");
  const numericHeading = rangeHeading(target, iterable, context.bindings);

  const body = block(field(node, "body"), depth + 1, context);
  const otherwise = alternative ? block(field(alternative, "body"), depth + 1, context) : [];

  return {
    kind: "for",
    line,
    sourceRange: headerRange(node, ":", iterable),
    target,
    iterable: iterable.text,
    text:
      numericHeading ??
      joinText(target, " in ", mathInSource(iterable, context.bindings) ?? iterable.text),
    body,
    else: otherwise,
  };
}

function subprogram(node: SyntaxNode, depth: number, context: Context): void {
  countBlocks(context, 2);
  const parameters = field(node, "parameters");
  const sourceBody = field(node, "body");
  const signature = field(node, "name").text + parameters.text;
  const nested = {
    ...context,
    bindings: collectBindings(sourceBody, context.bindings, parameters),
  };
  const body = block(sourceBody, depth + 1, nested);
  context.blocks = nested.blocks;
  context.subprograms.push({ line: lineOf(node), signature, body });
}

/** match с одним селектором, литералами и необязательной ветвью case _. */
function matchStatement(node: SyntaxNode, depth: number, context: Context): CaseStep | undefined {
  const subject = node.childForFieldName("subject");
  if (!subject || node.children.some((child) => child.type === ",")) return undefined;
  const clauses = field(node, "body").namedChildren.filter((child) => child.type === "case_clause");
  const groups = [];
  for (const clause of clauses) {
    const pattern = clause.namedChildren.find((child) => child.type === "case_pattern");
    const literal = pattern?.namedChildren[0];
    if (!pattern || clause.childForFieldName("guard")) return undefined;
    if (
      pattern.text !== "_" &&
      (!literal || !["integer", "float", "string", "true", "false", "none"].includes(literal.type))
    )
      return undefined;
    groups.push({ clause, pattern, body: field(clause, "consequence") });
  }
  const cases = groups.filter((group) => group.pattern.text !== "_");
  const fallback = groups.find((group) => group.pattern.text === "_");
  if (!cases.length || (fallback && fallback !== groups.at(-1))) return undefined;
  countBlocks(context, cases.length - 1);
  const value = expression(subject, context.bindings);
  return {
    kind: "case",
    line: lineOf(node),
    sourceRange: headerRange(node, ":", subject),
    arms: cases.map(({ clause, pattern, body }) => ({
      line: lineOf(clause),
      sourceRange: headerRange(clause, ":", pattern),
      condition: joinText(value, " = ", pattern.text),
      body: block(body, depth + 1, context),
    })),
    otherwise: fallback ? block(fallback.body, depth + 1, context) : [],
  };
}

function statement(
  node: SyntaxNode,
  depth: number,
  context: Context,
): PythonStep | readonly PythonStep[] | undefined {
  if (skipped.has(node.type)) return undefined;
  const definition = node.type === "decorated_definition" ? field(node, "definition") : node;
  if (definition.type === "function_definition" && !isAsync(definition)) {
    subprogram(definition, depth, context);
    return undefined;
  }
  if (node.type === "if_statement") return ifStatement(node, depth, context);
  const transferKind = transferKinds.get(node.type);
  if (transferKind) {
    return transferStep(node, transferKind, context);
  }
  countBlocks(context);
  if (definition.type === "function_definition") return unsupported(node, "async def", context);
  switch (node.type) {
    case "match_statement":
      return matchStatement(node, depth, context) ?? unsupported(node, "match", context);
    case "expression_statement":
      return { ...expressionStatement(node, context.bindings), sourceRange: rangeOf(node) };
    case "for_statement":
      return isAsync(node)
        ? unsupported(node, "async for", context)
        : forStatement(node, depth, context);
    case "while_statement": {
      if (node.childForFieldName("alternative")) return unsupported(node, "while … else", context);
      const condition = field(node, "condition");
      return {
        kind: "while",
        line: lineOf(node),
        sourceRange: headerRange(node, ":", condition),
        condition: expression(condition, context.bindings),
        body: block(field(node, "body"), depth + 1, context),
      };
    }
    default:
      return unsupported(node, keywords[node.type] ?? node.children[0]?.text ?? node.type, context);
  }
}

function block(node: SyntaxNode, depth: number, context: Context): PythonStep[] {
  if (depth > limits.depth) throw new LimitError(limitMessages.depth);
  return node.namedChildren.flatMap((child) => statement(child, depth, context) ?? []);
}

const headerKeyword = new RegExp(`^\\s*(?:async\\s+)?(?:${[...compoundKeywords].join("|")})\\b`);

function closingQuote(line: string, start: number, quote: string): number {
  for (let index = start + 1; index < line.length; index += 1) {
    const char = line[index];
    if (char === quote) return index;
    if (char === "\\") index += 1;
  }
  return -1;
}

/** Убирает литералы и комментарий, чтобы их двоеточия и скобки не влияли на диагностику. */
function stripStringsAndComment(line: string): string {
  const parts: string[] = [];
  const missingClosingQuote = new Set<string>();
  let start = 0;
  let endOfText = line.length;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === "#") {
      endOfText = index;
      break;
    }
    if ((char !== '"' && char !== "'") || missingClosingQuote.has(char)) continue;
    const end = closingQuote(line, index, char);
    if (end === -1) {
      // Без закрывающей кавычки этого типа повторно остаток строки не просматриваем.
      missingClosingQuote.add(char);
      continue;
    }
    parts.push(line.slice(start, index), '""');
    start = end + 1;
    index = end;
  }
  parts.push(line.slice(start, endOfText));
  return parts.join("");
}

const bracketDelta = (line: string) =>
  (line.match(/[([{]/g)?.length ?? 0) - (line.match(/[)\]}]/g)?.length ?? 0);

/**
 * Строки, где слово составной конструкции (`if`, `while`, `else` …) без `:` (design, решение 7).
 * tree-sitter в этом случае даёт `ERROR`, часто на следующей строке, — поэтому ищем по тексту.
 * Заголовок в скобках на несколько строк читается целиком.
 */
function missingColonLines(code: string): number[] {
  const lines = code.split("\n").map(stripStringsAndComment);
  const result: number[] = [];
  let depth = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (depth > 0 || !headerKeyword.test(line)) {
      depth = Math.max(0, depth + bracketDelta(line));
      continue;
    }
    let header = line;
    let open = bracketDelta(line);
    const start = i;
    while ((open > 0 || header.trimEnd().endsWith("\\")) && i + 1 < lines.length) {
      i += 1;
      header += ` ${lines[i] ?? ""}`;
      open += bracketDelta(lines[i] ?? "");
    }
    if (!header.replace(headerKeyword, "").includes(":")) result.push(start + 1);
  }
  return result;
}

/** Пропущенный узел-слово (имя, выражение) — назвать символ нельзя. */
const isNamedType = (type: string) =>
  /^[a-z]+(_[a-z]+)*$/.test(type) && !compoundKeywords.has(type);

function syntaxErrors(root: SyntaxNode): Diagnostic[] {
  const byLine = new Map<number, string>();
  const add = (line: number, message: string) => {
    // На строке — одно сообщение; названный символ точнее общей ошибки.
    if (!byLine.has(line) || byLine.get(line) === "ошибка в коде") byLine.set(line, message);
  };
  // Нет «:» — точная причина; узлы ERROR тогда её следствие, часто на другой строке.
  const colonLines = missingColonLines(root.text);
  for (const line of colonLines) add(line, "не хватает «:»");
  const visit = (node: SyntaxNode) => {
    if (node.isMissing) {
      add(lineOf(node), isNamedType(node.type) ? "ошибка в коде" : `не хватает «${node.type}»`);
    } else if (node.type === "ERROR") {
      // Внутренние ERROR — следствие внешней, их не показываем.
      if (colonLines.length === 0) add(lineOf(node), "ошибка в коде");
      return;
    }
    if (node.hasError) node.children.forEach(visit);
  };
  visit(root);
  if (byLine.size === 0) return [{ message: "Ошибка в коде" }];
  return [...byLine]
    .sort(([a], [b]) => a - b)
    .map(([line, message]) => lineDiagnostic(line, message));
}

interface ControlScope {
  readonly loopLine?: number;
  readonly functionLine?: number;
}

/** Контекст тела. У else цикла остаётся контекст окружающего блока. */
function bodyScope(node: SyntaxNode, scope: ControlScope): ControlScope {
  switch (node.type) {
    case "function_definition":
      return { functionLine: lineOf(node) };
    case "class_definition":
      return {};
    case "for_statement":
    case "while_statement":
      return { ...scope, loopLine: lineOf(node) };
    default:
      return scope;
  }
}

/** Проверки, для которых tree-sitter может вернуть дерево без синтаксической ошибки. */
function inspectProgram(root: SyntaxNode) {
  const diagnostics: Diagnostic[] = [];
  const transferTargets = new Map<string, number>();
  const pending: { node: SyntaxNode; scope: ControlScope }[] = [{ node: root, scope: {} }];
  for (let item = pending.pop(); item !== undefined; item = pending.pop()) {
    const { node, scope } = item;
    const kind = transferKinds.get(node.type);
    if (kind) {
      const target = kind === "return" ? scope.functionLine : scope.loopLine;
      if (target === undefined) {
        const area = kind === "return" ? "функции" : "цикла";
        diagnostics.push(lineDiagnostic(lineOf(node), `${kind} вне ${area}`));
      } else {
        transferTargets.set(locationKey(node), target);
      }
    }
    for (const child of node.namedChildren.toReversed()) {
      const isBlock = child.type === "block";
      if (isBlock && child.namedChildren.every((part) => part.type === "comment")) {
        diagnostics.push(lineDiagnostic(lineOf(node), "ожидается команда с отступом"));
        continue;
      }
      pending.push({ node: child, scope: isBlock ? bodyScope(node, scope) : scope });
    }
  }
  diagnostics.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return { diagnostics, transferTargets };
}

export interface ConvertOptions {
  /** Привязать комментарии `#` к шагам. Без этого комментарии не собираются. */
  readonly comments?: boolean;
}

/** Структура программы по корню дерева `module`, или ошибки: синтаксис, лимиты. */
export function convertPython(root: SyntaxNode, options: ConvertOptions = {}): PythonResult {
  const tooLong = checkCodeLength(root.text);
  if (tooLong) return { ok: false, errors: [{ message: tooLong }] };
  if (root.hasError) return { ok: false, errors: syntaxErrors(root) };
  const { diagnostics, transferTargets } = inspectProgram(root);
  if (diagnostics.length > 0) return { ok: false, errors: diagnostics };
  const context: Context = {
    warnings: [],
    subprograms: [],
    transferTargets,
    blocks: 0,
    bindings: collectBindings(root),
  };
  try {
    const body = block(root, 0, context);
    const subprograms = context.subprograms.sort((a, b) => a.line - b.line);
    const program = subprograms.length > 0 ? { body, subprograms } : { body };
    return {
      ok: true,
      program: attachComments(program, root, options.comments === true),
      warnings: context.warnings,
    };
  } catch (error) {
    if (error instanceof LimitError) return { ok: false, errors: [{ message: error.message }] };
    throw error;
  }
}

function transferStep(
  node: SyntaxNode,
  transferKind: TransferStep["kind"],
  context: Context,
): TransferStep {
  const targetLine = context.transferTargets.get(locationKey(node));
  if (targetLine === undefined) throw new Error("У перехода нет цели");
  const value = node.namedChildren.find((child) => child.type !== "comment");
  // break, continue и return без значения рисуются только линией.
  if (value) countBlocks(context);
  const transfer: TransferStep = {
    kind: transferKind,
    line: lineOf(node),
    sourceRange: rangeOf(node),
    targetLine,
    text: value ? expression(value, context.bindings) : [],
  };
  return transfer;
}
