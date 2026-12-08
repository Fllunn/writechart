import { checkCodeLength, limitMessages, limits } from "../limits.ts";
import type { Diagnostic, Program, Step } from "../structure.ts";
import { joinText, joinWith, type Text } from "../text.ts";
import type { SyntaxNode } from "./syntax-node.ts";

type PascalResult =
  | { readonly ok: true; readonly program: Program; readonly warnings: readonly Diagnostic[] }
  | { readonly ok: false; readonly errors: readonly Diagnostic[] };

class LimitError extends Error {}

const lineOf = (node: SyntaxNode) => node.startPosition.row + 1;
const at = (line: number, message: string): Diagnostic => ({
  line,
  message: `Строка ${line}: ${message}`,
});
const children = (node: SyntaxNode) => node.namedChildren.filter(({ type }) => type !== "comment");

const binaryLabels = new Map([
  ["+", "+"],
  ["-", "−"],
  ["*", "·"],
  ["/", "/"],
  ["div", "div"],
  ["mod", "mod"],
  ["=", "="],
  ["<>", "≠"],
  ["<", "<"],
  [">", ">"],
  ["<=", "≤"],
  [">=", "≥"],
  ["and", "И"],
  ["or", "ИЛИ"],
]);

// Приоритет в подписи схемы: сравнение читается раньше логических связок.
const captionPrecedence = new Map([
  ["or", 1],
  ["and", 2],
  ["not", 3],
  ["=", 4],
  ["<>", 4],
  ["<", 4],
  [">", 4],
  ["<=", 4],
  [">=", 4],
  ["+", 5],
  ["-", 5],
  ["*", 6],
  ["/", 6],
  ["div", 6],
  ["mod", 6],
]);

function operandText(node: SyntaxNode | null, depth: number, outerPrecedence: number) {
  const text = expression(node, depth);
  const operator = node?.childForFieldName("operator")?.text.toLowerCase();
  if (!text || !operator) return text;
  const precedence =
    node?.type === "exprUnary" && operator !== "not" ? 7 : captionPrecedence.get(operator);
  return precedence !== undefined && precedence < outerPrecedence ? joinText("(", text, ")") : text;
}

function expression(node: SyntaxNode | null | undefined, depth = 0): Text | undefined {
  if (!node) return undefined;
  if (depth > limits.depth) throw new LimitError(limitMessages.depth);
  switch (node.type) {
    case "identifier":
    case "literalNumber":
      return joinText(node.text);
    case "kTrue":
      return joinText("истина");
    case "kFalse":
      return joinText("ложь");
    case "literalString":
      return /^'(?:[^'\r\n]|'')*'$/.test(node.text)
        ? [{ kind: "quoted", text: node.text.slice(1, -1).replaceAll("''", "'") }]
        : undefined;
    case "exprParens": {
      const inner = expression(children(node)[0], depth + 1);
      return inner && joinText("(", inner, ")");
    }
    case "exprBinary": {
      const token = node.childForFieldName("operator")?.text.toLowerCase();
      if (!token) return undefined;
      const operator = binaryLabels.get(token);
      const precedence = captionPrecedence.get(token);
      if (!operator || precedence === undefined) return undefined;
      const left = operandText(node.childForFieldName("lhs"), depth + 1, precedence);
      const right = operandText(node.childForFieldName("rhs"), depth + 1, precedence);
      return left && right ? joinText(left, ` ${operator} `, right) : undefined;
    }
    case "exprUnary": {
      const token = node.childForFieldName("operator")?.text.toLowerCase();
      const operator = token === "not" ? "НЕ " : token && binaryLabels.get(token);
      const operand = operandText(
        node.childForFieldName("operand"),
        depth + 1,
        token === "not" ? 3 : 7,
      );
      return operator && operand ? joinText(operator, operand) : undefined;
    }
    default:
      return undefined;
  }
}

function assignment(node: SyntaxNode): Step | undefined {
  const target = node.childForFieldName("lhs");
  const value = node.childForFieldName("rhs");
  if (target?.type !== "identifier" || node.childForFieldName("operator")?.type !== "kAssign") {
    return undefined;
  }
  const label = expression(value);
  if (!label) return undefined;
  const operator = value?.childForFieldName("operator")?.text;
  const text =
    operator && ["=", "<>", "<", ">", "<=", ">="].includes(operator)
      ? joinText(target.text, " = (", label, ")")
      : joinText(target.text, " = ", label);
  return { kind: "process", line: lineOf(node), text };
}

function inputOutput(node: SyntaxNode): Step | undefined {
  const call = children(node)[0];
  if (!call) return undefined;
  const callee = call.type === "exprCall" ? call.childForFieldName("entity") : call;
  if (callee?.type !== "identifier") return undefined;
  const name = callee.text.toLowerCase();
  const input = name === "read" || name === "readln";
  if (!input && name !== "write" && name !== "writeln") return undefined;
  const args = call.childForFieldName("args");
  const argumentsList = args ? children(args) : [];
  if (argumentsList.length === 0 && (name === "read" || name === "write")) return undefined;
  const labels: Text[] = [];
  for (const argument of argumentsList) {
    if (input && argument.type !== "identifier") return undefined;
    const formatted = expression(argument);
    if (!formatted) return undefined;
    labels.push(formatted);
  }
  const label = input ? "Ввод" : "Вывод";
  return {
    kind: input ? "input" : "output",
    line: lineOf(node),
    text:
      labels.length === 0
        ? joinText(label)
        : joinText(label, input ? " " : ": ", joinWith(labels, ", ")),
  };
}

const scalarTypes = new Set([
  "boolean",
  "char",
  "string",
  "integer",
  "shortint",
  "smallint",
  "longint",
  "int64",
  "byte",
  "word",
  "cardinal",
  "longword",
  "qword",
  "real",
  "single",
  "double",
  "extended",
]);

function unsupportedDeclaration(section: SyntaxNode): SyntaxNode | undefined {
  const [header, ...declarations] = children(section);
  if (header?.type !== "kVar" || declarations.length === 0) return section;
  return declarations.find((node) => {
    const type = node.childForFieldName("type");
    return (
      node.type !== "declVar" ||
      !type ||
      !scalarTypes.has(type.text.toLowerCase()) ||
      children(node).some((child) => child.type !== "identifier" && child.type !== "type")
    );
  });
}

function syntaxErrors(root: SyntaxNode): Diagnostic[] {
  const byLine = new Map<number, string>();
  const pending = [{ node: root, parent: root }];
  for (let entry = pending.pop(); entry; entry = pending.pop()) {
    const { node, parent } = entry;
    if (node.isMissing) {
      const token =
        node.type === "kEndDot"
          ? "."
          : node.type.startsWith("k")
            ? node.type.slice(1).toLowerCase()
            : node.type;
      // Tree-sitter может поставить пропущенное ключевое слово уже на следующей строке.
      const location = node.type === "kThen" || node.type === "kDo" ? parent : node;
      byLine.set(lineOf(location), `не хватает «${token}»`);
    } else if (node.type === "ERROR" && !node.children.some((child) => child.hasError)) {
      // В широком ERROR незавершённое присваивание остаётся отдельным токеном :=.
      const assignmentOperator = node.children.findLast(({ type }) => type === "kAssign");
      const line = lineOf(assignmentOperator ?? node);
      if (!byLine.has(line)) byLine.set(line, "синтаксическая ошибка Pascal");
    }
    if (node.hasError) {
      for (const child of node.children.toReversed()) pending.push({ node: child, parent: node });
    }
  }
  if (byLine.size === 0) return [at(lineOf(root), "синтаксическая ошибка Pascal")];
  return [...byLine].sort(([a], [b]) => a - b).map(([line, message]) => at(line, message));
}

interface Conversion {
  readonly warnings: Diagnostic[];
  blocks: number;
}

function unsupported(node: SyntaxNode, context: Conversion): Step {
  const line = lineOf(node);
  const firstLine = node.text.split("\n", 1)[0]?.trim() ?? "";
  const keyword = firstLine.match(/^\w+/)?.[0]?.toLowerCase() ?? node.type;
  context.warnings.push(at(line, `${keyword} пока не поддерживается`));
  return { kind: "unsupported", line, keyword, firstLine };
}

function step(node: SyntaxNode, depth: number, context: Conversion): Step | undefined {
  const line = lineOf(node);
  switch (node.type) {
    case "assignment":
      return assignment(node);
    case "statement":
      return inputOutput(node);
    case "if":
    case "ifElse": {
      const condition = expression(node.childForFieldName("condition"));
      if (!condition) return undefined;
      return {
        kind: "if",
        line,
        condition,
        then: statements(node.childForFieldName("then"), depth + 1, context),
        else: statements(node.childForFieldName("else"), depth + 1, context),
      };
    }
    case "while": {
      const condition = expression(node.childForFieldName("condition"));
      return (
        condition && {
          kind: "while",
          line,
          condition,
          body: statements(node.childForFieldName("body"), depth + 1, context),
        }
      );
    }
    default:
      return undefined;
  }
}

function statements(node: SyntaxNode | null, depth: number, context: Conversion): Step[] {
  if (!node || ["kBegin", "kEnd", "comment", ";"].includes(node.type)) return [];
  if (depth > limits.depth) throw new LimitError(limitMessages.depth);
  const nested =
    node.type === "block" || node.type === "if" || node.type === "ifElse" || node.type === "while";
  if (nested && depth === limits.depth) throw new LimitError(limitMessages.depth);
  if (node.type === "block") {
    return children(node).flatMap((child) => statements(child, depth + 1, context));
  }
  context.blocks += 1;
  if (context.blocks > limits.blocks) throw new LimitError(limitMessages.blocks);
  return [step(node, depth, context) ?? unsupported(node, context)];
}

function failure(message: Diagnostic): PascalResult {
  return { ok: false, errors: [message] };
}

function firstDirective(root: SyntaxNode): SyntaxNode | undefined {
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.type === "pp" || (node.type === "comment" && node.text.startsWith("(*$"))) {
      return node;
    }
    for (const child of node.namedChildren.toReversed()) pending.push(child);
  }
  return undefined;
}

/** Дерево учебной программы Pascal → общие шаги алгоритма. */
export function convertPascal(root: SyntaxNode): PascalResult {
  const tooLong = checkCodeLength(root.text);
  if (tooLong) return failure({ message: tooLong });
  if (root.hasError) return { ok: false, errors: syntaxErrors(root) };
  const directive = firstDirective(root);
  if (directive) {
    return failure(at(lineOf(directive), "директивы компилятора Pascal пока не поддерживаются"));
  }

  const [program, ...rest] = children(root);
  if (root.type !== "root" || program?.type !== "program" || rest.length > 0) {
    return failure(at(lineOf(program ?? root), "ожидается программа Pascal с блоком begin … end."));
  }
  const parts = children(program);
  for (const part of parts) {
    if (["kProgram", "moduleName", "block", "kEndDot"].includes(part.type)) continue;
    const declaration = part.type === "declVars" ? unsupportedDeclaration(part) : part;
    if (declaration) {
      return failure(at(lineOf(declaration), "раздел программы Pascal пока не поддерживается"));
    }
  }
  const body = parts.find(({ type }) => type === "block");
  if (!body) return failure(at(lineOf(program), "ожидается блок begin … end."));

  const context: Conversion = { warnings: [], blocks: 2 };
  try {
    return {
      ok: true,
      program: { body: children(body).flatMap((node) => statements(node, 0, context)) },
      warnings: context.warnings,
    };
  } catch (error) {
    if (!(error instanceof LimitError)) throw error;
    return failure({ message: error.message });
  }
}
