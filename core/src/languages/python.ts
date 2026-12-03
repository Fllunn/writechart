// Дерево разбора Python (tree-sitter-python) → структура программы.
import { checkCodeLength, limitMessages, limits } from "../limits.ts";
import type { Diagnostic, ForStep, Program, Step, Subprogram, TransferStep } from "../structure.ts";
import { joinText, joinWith, type Text } from "../text.ts";
import { assignment, augmentedAssignment, expression, printArguments } from "./notation.ts";
import { field, type SyntaxNode } from "./syntax-node.ts";

export type PythonResult =
  | { readonly ok: true; readonly program: Program; readonly warnings: readonly Diagnostic[] }
  | { readonly ok: false; readonly errors: readonly Diagnostic[] };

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

class LimitError extends Error {}

interface Context {
  readonly warnings: Diagnostic[];
  readonly subprograms: Subprogram[];
  readonly transferTargets: ReadonlyMap<string, number>;
  readonly canFormatBuiltinRange: () => boolean;
  blocks: number;
}

const lineOf = (node: SyntaxNode) => node.startPosition.row + 1;
const at = (line: number, message: string): Diagnostic => ({
  line,
  message: `Строка ${line}: ${message}`,
});
const firstLine = (node: SyntaxNode): string => (node.text.split("\n")[0] ?? "").trim();
const locationKey = ({ startPosition: { row, column } }: SyntaxNode): string => `${row}:${column}`;

function containsInputCall(node: SyntaxNode): boolean {
  if (node.type === "call" && node.childForFieldName("function")?.text === "input") return true;
  return node.namedChildren.some(containsInputCall);
}

function inputText(targets: readonly SyntaxNode[] = []): Text {
  if (targets.length === 0) return joinText("Ввод");
  const names = targets.flatMap((target) =>
    ["pattern_list", "tuple_pattern", "list_pattern"].includes(target.type)
      ? target.namedChildren.filter((child) => child.type !== "comment").map(expression)
      : [expression(target)],
  );
  return joinText("Ввод ", joinWith(names, ", "));
}

function outputText(call: SyntaxNode): Text {
  const args = printArguments(field(call, "arguments"));
  return args.length === 0 ? joinText("Вывод") : joinText("Вывод: ", joinWith(args, ", "));
}

function unsupported(node: SyntaxNode, keyword: string, context: Context): Step {
  const line = lineOf(node);
  context.warnings.push(at(line, `${keyword} пока не поддерживается`));
  return { kind: "unsupported", line, keyword, firstLine: firstLine(node) };
}

function expressionStatement(node: SyntaxNode): Step {
  const line = lineOf(node);
  const [inner, ...rest] = node.namedChildren;
  if (!inner || rest.length > 0) return { kind: "process", line, text: expression(node) };
  if (inner.type === "assignment") {
    const right = inner.childForFieldName("right");
    if (right && containsInputCall(right)) {
      const targets = [field(inner, "left")];
      for (let value = right; value.type === "assignment"; value = field(value, "right")) {
        targets.push(field(value, "left"));
      }
      return { kind: "input", line, text: inputText(targets) };
    }
    return { kind: "process", line, text: assignment(inner) };
  }
  if (inner.type === "augmented_assignment")
    return { kind: "process", line, text: augmentedAssignment(inner) };
  if (inner.type === "call") {
    const name = inner.childForFieldName("function")?.text;
    if (name === "print") return { kind: "output", line, text: outputText(inner) };
    if (name === "input") return { kind: "input", line, text: inputText() };
  }
  return { kind: "process", line, text: expression(inner) };
}

function countBlocks(context: Context, count = 1): void {
  context.blocks += count;
  if (context.blocks + 2 > limits.blocks) throw new LimitError(limitMessages.blocks);
}

function ifStatement(node: SyntaxNode, depth: number, context: Context): Step {
  const alternatives = node.children.filter(
    (child) => child.type === "elif_clause" || child.type === "else_clause",
  );
  let otherwise: readonly Step[] = [];
  for (const clause of alternatives.toReversed()) {
    if (clause.type === "else_clause") {
      otherwise = block(field(clause, "body"), depth + 1, context);
    } else {
      countBlocks(context);
      otherwise = [
        {
          kind: "if",
          line: lineOf(clause),
          condition: expression(field(clause, "condition")),
          then: block(field(clause, "consequence"), depth + 1, context),
          else: otherwise,
        },
      ];
    }
  }
  return {
    kind: "if",
    line: lineOf(node),
    condition: expression(field(node, "condition")),
    then: block(field(node, "consequence"), depth + 1, context),
    else: otherwise,
  };
}

function unwrapParentheses(node: SyntaxNode): SyntaxNode {
  let current = node;
  while (current.type === "parenthesized_expression") {
    const inner = current.namedChildren.find((child) => child.type !== "comment");
    if (!inner) break;
    current = inner;
  }
  return current;
}

const isRangeName = (node: SyntaxNode | null | undefined): boolean =>
  node?.type === "identifier" && node.text === "range";

/** Не раскрываем диапазон, если имя используется вне прямого вызова или есть импорт со звёздочкой. */
function canFormatBuiltinRange(root: SyntaxNode): boolean {
  const pending = [root];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    if (node.type === "wildcard_import" || isRangeName(node)) return false;
    const children = node.namedChildren;
    const callee = node.type === "call" ? children[0] : undefined;
    const directRangeCall = callee !== undefined && isRangeName(unwrapParentheses(callee));
    for (const child of directRangeCall ? children.slice(1) : children) pending.push(child);
  }
  return true;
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

function rangeHeading(target: string, iterable: SyntaxNode): string | undefined {
  const call = unwrapParentheses(iterable);
  if (call.type !== "call" || !isRangeName(unwrapParentheses(field(call, "function")))) {
    return undefined;
  }
  const argumentsNode = field(call, "arguments");
  if (argumentsNode.type !== "argument_list") return undefined;
  const args = argumentsNode.namedChildren.filter((child) => child.type !== "comment");
  if (args.length < 1 || args.length > 3) return undefined;
  const [first, second, third] = args.map(readInteger);
  const start = args.length === 1 ? 0n : first;
  const stop = args.length === 1 ? first : second;
  const step = args.length === 3 ? third : 1n;
  if (start === undefined || stop === undefined || step === undefined || step === 0n) {
    return undefined;
  }

  const forward = step > 0n;
  const distance = forward ? stop - start : start - stop;
  if (distance <= 0n) return undefined;
  const last = start + ((distance - 1n) / (forward ? step : -step)) * step;
  return `${target} от ${start} до ${last}, шаг ${step}`;
}

function forStatement(node: SyntaxNode, depth: number, context: Context): ForStep {
  const line = lineOf(node);
  const target = field(node, "left").text;
  const iterable = field(node, "right");
  const alternative = node.childForFieldName("alternative");
  const numericHeading = context.canFormatBuiltinRange()
    ? rangeHeading(target, iterable)
    : undefined;

  // Пока раскладка показывает заглушку, сохраняем предупреждение только о самом цикле.
  context.warnings.push(at(line, "for пока не поддерживается"));
  const nested = { ...context, warnings: [] };
  const body = block(field(node, "body"), depth + 1, nested);
  const otherwise = alternative ? block(field(alternative, "body"), depth + 1, nested) : [];
  context.blocks = nested.blocks;

  return {
    kind: "for",
    line,
    target,
    iterable: iterable.text,
    text: joinText(numericHeading ?? `${target} in ${iterable.text}`),
    body,
    else: otherwise,
    firstLine: firstLine(node),
  };
}

function subprogram(node: SyntaxNode, depth: number, context: Context): void {
  countBlocks(context, 2);
  const signature = field(node, "name").text + field(node, "parameters").text;
  // Предупреждения тела будут видны вместе со схемой подпрограммы.
  const nested = { ...context, warnings: [] };
  const body = block(field(node, "body"), depth + 1, nested);
  context.blocks = nested.blocks;
  context.subprograms.push({ line: lineOf(node), signature, body });
}

function statement(node: SyntaxNode, depth: number, context: Context): Step | undefined {
  if (skipped.has(node.type)) return undefined;
  const definition = node.type === "decorated_definition" ? field(node, "definition") : node;
  if (definition.type === "function_definition") {
    subprogram(definition, depth, context);
    return undefined;
  }
  countBlocks(context);
  const transferKind = transferKinds.get(node.type);
  if (transferKind) {
    const targetLine = context.transferTargets.get(locationKey(node));
    if (targetLine === undefined) throw new Error("У перехода нет цели");
    const value = node.namedChildren.find((child) => child.type !== "comment");
    return {
      kind: transferKind,
      line: lineOf(node),
      targetLine,
      text: value ? expression(value) : [],
      firstLine: firstLine(node),
    };
  }
  switch (node.type) {
    case "expression_statement":
      return expressionStatement(node);
    case "if_statement":
      return ifStatement(node, depth, context);
    case "for_statement":
      return node.children.some((child) => child.type === "async")
        ? unsupported(node, "for", context)
        : forStatement(node, depth, context);
    case "while_statement":
      if (node.childForFieldName("alternative")) return unsupported(node, "while … else", context);
      return {
        kind: "while",
        line: lineOf(node),
        condition: expression(field(node, "condition")),
        body: block(field(node, "body"), depth + 1, context),
      };
    default:
      return unsupported(node, keywords[node.type] ?? node.children[0]?.text ?? node.type, context);
  }
}

function block(node: SyntaxNode, depth: number, context: Context): Step[] {
  if (depth > limits.depth) throw new LimitError(limitMessages.depth);
  return node.namedChildren.flatMap((child) => statement(child, depth, context) ?? []);
}

const headerKeyword = new RegExp(`^\\s*(?:async\\s+)?(?:${[...compoundKeywords].join("|")})\\b`);

/** Строка без строковых литералов и комментария — чтобы `:`, `#` и скобки в тексте не мешали. */
const stripStringsAndComment = (line: string) =>
  line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""').replace(/#.*$/, "");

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
  return [...byLine].sort(([a], [b]) => a - b).map(([line, message]) => at(line, message));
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
        diagnostics.push(at(lineOf(node), `${kind} вне ${area}`));
      } else {
        transferTargets.set(locationKey(node), target);
      }
    }
    for (const child of node.namedChildren.toReversed()) {
      const isBlock = child.type === "block";
      if (isBlock && child.namedChildren.every((part) => part.type === "comment")) {
        diagnostics.push(at(lineOf(node), "ожидается команда с отступом"));
        continue;
      }
      pending.push({ node: child, scope: isBlock ? bodyScope(node, scope) : scope });
    }
  }
  diagnostics.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return { diagnostics, transferTargets };
}

/** Структура программы по корню дерева `module`, или ошибки: синтаксис, лимиты. */
export function convertPython(root: SyntaxNode): PythonResult {
  const tooLong = checkCodeLength(root.text);
  if (tooLong) return { ok: false, errors: [{ message: tooLong }] };
  if (root.hasError) return { ok: false, errors: syntaxErrors(root) };
  const { diagnostics, transferTargets } = inspectProgram(root);
  if (diagnostics.length > 0) return { ok: false, errors: diagnostics };
  let builtinRange: boolean | undefined;
  const context: Context = {
    warnings: [],
    subprograms: [],
    transferTargets,
    blocks: 0,
    canFormatBuiltinRange: () => (builtinRange ??= canFormatBuiltinRange(root)),
  };
  try {
    const body = block(root, 0, context);
    const subprograms = context.subprograms.sort((a, b) => a.line - b.line);
    const program = subprograms.length > 0 ? { body, subprograms } : { body };
    return { ok: true, program, warnings: context.warnings };
  } catch (error) {
    if (error instanceof LimitError) return { ok: false, errors: [{ message: error.message }] };
    throw error;
  }
}
