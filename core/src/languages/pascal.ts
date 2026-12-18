import { checkCodeLength, limitMessages, limits } from "../limits.ts";
import type { CaseArm, Diagnostic, ForStep, Step, Subprogram } from "../structure.ts";
import { joinText, joinWith, type Text } from "../text.ts";
import { formatMathCall } from "./math-notation.ts";
import { children, PascalScope, routineHeader, unsupportedVariable } from "./pascal-bindings.ts";
import {
  attachPascalComments,
  commentTargets,
  textWithoutComments,
  type CommentTarget,
} from "./pascal-comments.ts";
import {
  addBlocks,
  LimitError,
  lineDiagnostic,
  lineOf,
  unsupportedStep,
  type ConversionResult,
} from "./conversion.ts";
import { headerRange, rangeOf, type SyntaxNode } from "./syntax-node.ts";
import { elseLines, withRelatedLines } from "./related-lines.ts";

class DeclarationError extends Error {
  readonly line: number;
  constructor(node: SyntaxNode) {
    super("раздел программы Pascal пока не поддерживается");
    this.line = lineOf(node);
  }
}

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

function operandText(
  node: SyntaxNode | null,
  depth: number,
  outerPrecedence: number,
  scope: PascalScope,
  allowUnresolvedCalls: boolean,
) {
  const text = expression(node, scope, depth, allowUnresolvedCalls);
  const operator = node?.childForFieldName("operator")?.text.toLowerCase();
  if (!text || !operator) return text;
  const precedence =
    node?.type === "exprUnary" && operator !== "not" ? 7 : captionPrecedence.get(operator);
  return precedence !== undefined && precedence < outerPrecedence ? joinText("(", text, ")") : text;
}

function expression(
  node: SyntaxNode | null | undefined,
  scope: PascalScope,
  depth = 0,
  allowUnresolvedCalls = false,
): Text | undefined {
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
    case "exprCall": {
      const callee = node.childForFieldName("entity");
      if (scope.standardMath(callee)) return callText(node, scope, depth, allowUnresolvedCalls);
      if (callee?.type !== "identifier") return undefined;
      const routine = scope.lookup(callee.text);
      return (allowUnresolvedCalls && routine === undefined) ||
        (routine !== "variable" && routine?.kind === "function")
        ? callText(node, scope, depth, allowUnresolvedCalls)
        : undefined;
    }
    case "exprParens": {
      const inner = expression(children(node)[0], scope, depth + 1, allowUnresolvedCalls);
      return inner && joinText("(", inner, ")");
    }
    case "exprBinary": {
      const token = node.childForFieldName("operator")?.text.toLowerCase();
      if (!token) return undefined;
      const operator = binaryLabels.get(token);
      const precedence = captionPrecedence.get(token);
      if (!operator || precedence === undefined) return undefined;
      const left = operandText(
        node.childForFieldName("lhs"),
        depth + 1,
        precedence,
        scope,
        allowUnresolvedCalls,
      );
      const right = operandText(
        node.childForFieldName("rhs"),
        depth + 1,
        precedence,
        scope,
        allowUnresolvedCalls,
      );
      return left && right ? joinText(left, ` ${operator} `, right) : undefined;
    }
    case "exprUnary": {
      const token = node.childForFieldName("operator")?.text.toLowerCase();
      const operator = token === "not" ? "НЕ " : token && binaryLabels.get(token);
      const operand = operandText(
        node.childForFieldName("operand"),
        depth + 1,
        token === "not" ? 3 : 7,
        scope,
        allowUnresolvedCalls,
      );
      return operator && operand ? joinText(operator, operand) : undefined;
    }
    default:
      return undefined;
  }
}

function callText(
  node: SyntaxNode,
  scope: PascalScope,
  depth = 0,
  allowUnresolvedCalls = false,
): Text | undefined {
  const name = node.childForFieldName("entity");
  if (!name) return undefined;
  const args = node.childForFieldName("args");
  const operands = args ? children(args) : [];
  const values = operands.map((child) => expression(child, scope, depth + 1, allowUnresolvedCalls));
  if (!values.every((value) => value !== undefined)) return undefined;
  const formula = formatMathCall(
    scope.standardMath(name),
    values.map((text, index) => ({
      value: { text, parenthesized: operands[index]?.type === "exprParens" },
    })),
    (value) => value,
  );
  return formula ?? joinText(name.text, "(", joinWith(values, ", "), ")");
}

function callsRoutine(node: SyntaxNode | null, scope: PascalScope): boolean {
  if (!node) return false;
  const pending = [node];
  for (let part = pending.pop(); part; part = pending.pop()) {
    if (part.type === "exprCall") {
      if (!scope.standardMath(part.childForFieldName("entity"))) return true;
      const args = part.childForFieldName("args");
      if (args) pending.push(...children(args));
      continue;
    }
    if (part.type === "identifier" && scope.implicitCall(part.text)) return true;
    for (const child of children(part)) pending.push(child);
  }
  return false;
}

function assignment(node: SyntaxNode, scope: PascalScope): Step | undefined {
  const target = node.childForFieldName("lhs");
  const value = node.childForFieldName("rhs");
  if (target?.type !== "identifier" || node.childForFieldName("operator")?.type !== "kAssign") {
    return undefined;
  }
  const label = expression(value, scope);
  if (!label) return undefined;
  const operator = value?.childForFieldName("operator")?.text;
  const text =
    operator && ["=", "<>", "<", ">", "<=", ">="].includes(operator)
      ? joinText(target.text, " = (", label, ")")
      : joinText(target.text, " = ", label);
  return { kind: callsRoutine(value, scope) ? "predefined" : "process", line: lineOf(node), text };
}

function callStatement(node: SyntaxNode, scope: PascalScope): Step | undefined {
  const call = children(node)[0];
  if (!call) return undefined;
  const callee = call.type === "exprCall" ? call.childForFieldName("entity") : call;
  if (call.type === "exprCall" && scope.standardMath(callee)) {
    const text = callText(call, scope);
    return text && { kind: "process", line: lineOf(node), text };
  }
  if (callee?.type !== "identifier") return undefined;
  const binding = scope.lookup(callee.text);
  if (binding === "variable") return undefined;
  if (binding) {
    const text = call.type === "exprCall" ? callText(call, scope) : joinText(callee.text);
    return text && { kind: "predefined", line: lineOf(node), text };
  }
  return inputOutput(call, callee.text.toLowerCase(), lineOf(node), scope);
}

function inputOutput(
  call: SyntaxNode,
  name: string,
  line: number,
  scope: PascalScope,
): Step | undefined {
  const input = name === "read" || name === "readln";
  if (!input && name !== "write" && name !== "writeln") return undefined;
  const args = call.childForFieldName("args");
  const argumentsList = args ? children(args) : [];
  if (argumentsList.length === 0 && (name === "read" || name === "write")) return undefined;
  const labels: Text[] = [];
  for (const argument of argumentsList) {
    if (input && argument.type !== "identifier") return undefined;
    const formatted = expression(argument, scope);
    if (!formatted) return undefined;
    labels.push(formatted);
  }
  const label = input ? "Ввод" : "Вывод";
  return {
    kind: input ? "input" : "output",
    line,
    text:
      labels.length === 0
        ? joinText(label)
        : joinText(label, input ? " " : ": ", joinWith(labels, ", ")),
  };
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
  if (byLine.size === 0) return [lineDiagnostic(lineOf(root), "синтаксическая ошибка Pascal")];
  return [...byLine]
    .sort(([a], [b]) => a - b)
    .map(([line, message]) => lineDiagnostic(line, message));
}

interface Conversion {
  readonly loops: number[];
  readonly entries: number[];
  mainExit?: number;
  readonly warnings: Diagnostic[];
  blocks: number;
  scope: PascalScope;
  readonly subprograms: Subprogram[];
  readonly targets: CommentTarget[];
}

function unsupported(node: SyntaxNode, context: Conversion): Step {
  const firstLine = textWithoutComments(node).split("\n", 1)[0]?.trim() ?? "";
  const keyword = firstLine.match(/^\w+/)?.[0]?.toLowerCase() ?? node.type;
  return unsupportedStep(lineOf(node), keyword, firstLine, context.warnings);
}

function loopBody(node: SyntaxNode, depth: number, context: Conversion) {
  context.loops.push(lineOf(node));
  const steps = statements(node.childForFieldName("body"), depth + 1, context);
  context.loops.pop();
  return steps;
}

function forStep(node: SyntaxNode, depth: number, context: Conversion): ForStep | undefined {
  const start = node.childForFieldName("start");
  const target = start?.childForFieldName("lhs");
  const first = start?.childForFieldName("rhs");
  const last = node.childForFieldName("end");
  const direction = children(node).find(({ type }) => type === "kTo" || type === "kDownto");
  if (target?.type !== "identifier" || !first || !last || !direction) return undefined;
  // Граница цикла остаётся выражением в подписи, включая вызовы вроде Abs(n).
  const from = expression(first, context.scope, 0, true);
  const to = expression(last, context.scope, 0, true);
  if (!from || !to) return undefined;
  const descending = direction.type === "kDownto";
  return {
    kind: "for",
    line: lineOf(node),
    sourceRange: headerRange(node, "kDo", last),
    target: target.text,
    iterable: `${first.text} ${direction.text.toLowerCase()} ${last.text}`,
    text: joinText(target.text, " от ", from, descending ? " вниз до " : " до ", to),
    body: loopBody(node, depth, context),
    else: [],
  };
}

function step(node: SyntaxNode, depth: number, context: Conversion): Step | undefined {
  const line = lineOf(node);
  switch (node.type) {
    case "assignment":
      return assignment(node, context.scope);
    case "statement": {
      const name = children(node)[0]?.text.toLowerCase();
      const targetLine = name === "exit" ? context.entries.at(-1) : context.loops.at(-1);
      if (
        (name === "continue" || name === "break" || name === "exit") &&
        targetLine !== undefined &&
        !context.scope.lookup(name)
      ) {
        if (name === "exit" && context.entries.length === 1) context.mainExit = targetLine;
        return { kind: name === "exit" ? "return" : name, line, targetLine, text: [] };
      }
      return callStatement(node, context.scope);
    }
    case "for":
      return forStep(node, depth, context);
    case "if":
    case "ifElse": {
      const conditionNode = node.childForFieldName("condition");
      const condition = expression(conditionNode, context.scope);
      if (!conditionNode || !condition) return undefined;
      const alternative = node.childForFieldName("else");
      const step: Step = {
        kind: "if",
        line,
        sourceRange: headerRange(node, "kThen", conditionNode),
        condition,
        then: statements(node.childForFieldName("then"), depth + 1, context),
        else: statements(alternative, depth + 1, context),
      };
      const elseToken = node.children.find((child) => child.type === "kElse");
      return withRelatedLines(step, elseLines(elseToken, alternative, ["if", "ifElse"]));
    }
    case "while":
    case "repeat": {
      const conditionNode = node.childForFieldName("condition");
      const condition = expression(conditionNode, context.scope);
      if (!conditionNode || !condition) return undefined;
      const until = node.children.find((child) => child.type === "kUntil");
      return {
        kind: node.type,
        line,
        sourceRange:
          node.type === "repeat"
            ? rangeOf(until ?? conditionNode, conditionNode)
            : headerRange(node, "kDo", conditionNode),
        condition,
        body: loopBody(node, depth, context),
      };
    }
    default:
      return undefined;
  }
}

function caseConstant(node: SyntaxNode, scope: PascalScope): Text | undefined {
  if (node.type === "literalString") {
    const [part, ...rest] = children(node);
    if (part?.type === "literalChar" && rest.length === 0) return joinText(part.text);
  }
  return expression(node, scope);
}

function caseLabel(node: SyntaxNode, value: Text, scope: PascalScope): Text | undefined {
  if (node.type !== "range") {
    const label = caseConstant(node, scope);
    return label && joinText(value, " = ", label);
  }
  const [first, last] = children(node).map((child) => caseConstant(child, scope));
  return first && last ? joinText(first, " ≤ ", value, " ≤ ", last) : undefined;
}

function caseSteps(node: SyntaxNode, depth: number, context: Conversion): Step[] | undefined {
  const parts = children(node);
  const selector = parts[1];
  const text = expression(selector, context.scope);
  if (!selector || !text) return undefined;
  const line = lineOf(node);
  const hasCall = callsRoutine(selector, context.scope);
  const calculate =
    hasCall ||
    !["identifier", "literalString", "literalNumber", "kTrue", "kFalse"].includes(selector.type);
  const value = calculate ? joinText("Значение выбора") : text;
  const branches = parts.filter(({ type }) => type === "caseCase");
  const conditions = branches.map((branch) => {
    const labels = branch.childForFieldName("label");
    const tests = labels
      ? children(labels).map((label) => caseLabel(label, value, context.scope))
      : [];
    return tests.length && tests.every((test) => test !== undefined)
      ? joinWith(tests, " ИЛИ ")
      : undefined;
  });
  if (!conditions.length || conditions.some((condition) => condition === undefined))
    return undefined;
  const elseIndex = parts.findIndex(({ type }) => type === "kElse");
  const arms: CaseArm[] = branches.map((branch, index) => ({
    line: lineOf(branch),
    sourceRange: rangeOf(branch.childForFieldName("label") ?? branch),
    condition: conditions[index] ?? [],
    body: statements(branch.childForFieldName("body"), depth + 1, context),
  }));
  branches.forEach((branch, index) => {
    const label = branch.childForFieldName("label");
    const arm = arms[index];
    if (label && arm) context.targets.push(...commentTargets(label, arm));
  });
  const otherwise =
    elseIndex < 0
      ? []
      : parts.slice(elseIndex + 1, -1).flatMap((part) => statements(part, depth + 1, context));
  addBlocks(context, branches.length - 1 + Number(calculate));
  const selection: Step = {
    kind: "case",
    line,
    sourceRange: headerRange(node, "kOf", selector),
    arms,
    otherwise,
  };
  return calculate
    ? [
        {
          kind: hasCall ? "predefined" : "process",
          line,
          sourceRange: rangeOf(selector),
          text: joinText(value, " = ", text),
        },
        selection,
      ]
    : [selection];
}

const compoundStatements = new Set(["block", "if", "ifElse", "while", "for", "repeat", "case"]);

function statements(node: SyntaxNode | null, depth: number, context: Conversion): Step[] {
  if (!node || ["kBegin", "kEnd", "comment", ";"].includes(node.type)) return [];
  if (depth > limits.depth) throw new LimitError(limitMessages.depth);
  if (compoundStatements.has(node.type) && depth === limits.depth) {
    throw new LimitError(limitMessages.depth);
  }
  if (node.type === "block") {
    return children(node).flatMap((child) => statements(child, depth + 1, context));
  }
  if (node.type === "statements") {
    return children(node).flatMap((child) => statements(child, depth, context));
  }
  addBlocks(context, 1);
  const converted =
    node.type === "case"
      ? (caseSteps(node, depth, context) ?? [unsupported(node, context)])
      : [step(node, depth, context) ?? unsupported(node, context)];
  const steps = converted.map((step) =>
    step.sourceRange ? step : { ...step, sourceRange: rangeOf(node) },
  );
  const [first] = steps;
  if (first) context.targets.push(...commentTargets(node, first));
  return steps;
}

function failure(message: Diagnostic): ConversionResult {
  return { ok: false, errors: [message] };
}

function blockBody(node: SyntaxNode, context: Conversion, depth = 0): Step[] {
  return children(node).flatMap((child) => statements(child, depth, context));
}

function declarations(parts: readonly SyntaxNode[], depth: number, context: Conversion): void {
  for (const part of parts) {
    if (part.type === "kProgram" || part.type === "moduleName") continue;
    if (part.type === "declUses") {
      context.scope.importUnits(part);
      continue;
    }
    if (part.type === "defProc") {
      subprogram(part, depth + 1, context);
      continue;
    }
    if (part.type !== "declVars") throw new DeclarationError(part);
    const invalid = unsupportedVariable(part);
    if (invalid) throw new DeclarationError(invalid);
    context.scope.declareVariables(children(part));
  }
}

function subprogram(node: SyntaxNode, depth: number, context: Conversion): void {
  if (depth > limits.depth) throw new LimitError(limitMessages.depth);
  const header = node.childForFieldName("header");
  const body = node.childForFieldName("body");
  const parsed = header && routineHeader(header);
  if (!header || !parsed || body?.type !== "block") throw new DeclarationError(header ?? node);
  addBlocks(context, 2);
  const parent = context.scope;
  parent.declare(parsed.name, parsed.routine);
  context.scope = new PascalScope(parent, parsed.routine);
  context.scope.declareVariables(parsed.routine.parameters);

  const index = context.subprograms.length;
  const parts = children(node);
  const beforeBody = parts.slice(
    1,
    parts.findIndex(({ type }) => type === "block"),
  );
  declarations(beforeBody, depth, context);
  context.entries.push(lineOf(node));
  const part = {
    signature: textWithoutComments(header).trim().replace(/;$/, "").replace(/\s+/g, " "),
    line: lineOf(node),
    body: blockBody(body, context, depth),
  };
  context.subprograms.splice(index, 0, part);
  context.targets.push(...commentTargets(header, part));
  context.entries.pop();
  context.scope = parent;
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
export function convertPascal(
  root: SyntaxNode,
  options: { readonly comments?: boolean } = {},
): ConversionResult {
  const tooLong = checkCodeLength(root.text);
  if (tooLong) return failure({ message: tooLong });
  if (root.hasError) return { ok: false, errors: syntaxErrors(root) };
  const directive = firstDirective(root);
  if (directive) {
    return failure(
      lineDiagnostic(lineOf(directive), "директивы компилятора Pascal пока не поддерживаются"),
    );
  }

  const [program, ...rest] = children(root);
  if (root.type !== "root" || program?.type !== "program" || rest.length > 0) {
    return failure(
      lineDiagnostic(lineOf(program ?? root), "ожидается программа Pascal с блоком begin … end."),
    );
  }
  const parts = children(program);
  const body = parts.find(({ type }) => type === "block");
  if (!body) return failure(lineDiagnostic(lineOf(program), "ожидается блок begin … end."));

  const context: Conversion = {
    loops: [],
    entries: [lineOf(program)],
    warnings: [],
    blocks: 2,
    scope: new PascalScope(),
    subprograms: [],
    targets: [],
  };
  try {
    declarations(parts.slice(0, parts.indexOf(body)), 0, context);
    const main = blockBody(body, context);
    attachPascalComments(root, context.targets, options.comments === true);
    return {
      ok: true,
      program: {
        body: main,
        ...(context.mainExit ? { line: context.mainExit } : {}),
        ...(context.subprograms.length ? { subprograms: context.subprograms } : {}),
      },
      warnings: context.warnings,
    };
  } catch (error) {
    if (error instanceof DeclarationError)
      return failure(lineDiagnostic(error.line, error.message));
    if (!(error instanceof LimitError)) throw error;
    return failure({ message: error.message });
  }
}
