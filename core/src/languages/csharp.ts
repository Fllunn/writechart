import { checkCodeLength, limitMessages, limits } from "../limits.ts";
import type { Diagnostic, Step } from "../structure.ts";
import { joinText } from "../text.ts";
import {
  CSharpLimitError,
  expression,
  inputExpression,
  operands,
  outputText,
  readLine,
  standardMathText,
} from "./csharp-expressions.ts";
import { collectCSharpMath, type CSharpMathBindings } from "./csharp-math-bindings.ts";
import { lineDiagnostic as at, lineOf, type ConversionResult } from "./conversion.ts";
import { syntaxErrors } from "./csharp-diagnostics.ts";
import { elseLines, withRelatedLines } from "./related-lines.ts";
import { field, headerRange, rangeOf, type SyntaxNode } from "./syntax-node.ts";

function isNamedMain(node: SyntaxNode): boolean {
  return node.type === "method_declaration" && field(node, "name").text === "Main";
}

const entryModifiers = new Set(["static", "public", "private", "protected", "internal"]);

function mainBody(method: SyntaxNode): SyntaxNode | undefined {
  const modifiers = operands(method).filter((child) => child.type === "modifier");
  const body = method.childForFieldName("body");
  if (
    body?.type !== "block" ||
    field(method, "returns").text !== "void" ||
    operands(field(method, "parameters")).length !== 0 ||
    method.childForFieldName("type_parameters") ||
    !modifiers.some((modifier) => modifier.text === "static") ||
    modifiers.some((modifier) => !entryModifiers.has(modifier.text))
  )
    return undefined;
  return body;
}

function inspectDeclarations(root: SyntaxNode) {
  const methods: SyntaxNode[] = [];
  const warnings: Diagnostic[] = [];
  const pending = operands(root).reverse();
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.type === "namespace_declaration" || node.type === "class_declaration") {
      const body = node.childForFieldName("body");
      if (!body) continue;
      const members = operands(body);
      if (node.type === "class_declaration") methods.push(...members.filter(isNamedMain));
      for (const member of members.toReversed()) pending.push(member);
    } else if (
      (node.type === "field_declaration" &&
        node.namedChildren.some(
          (child) =>
            child.type === "variable_declaration" &&
            operands(child).some(
              (declarator) =>
                declarator.type === "variable_declarator" &&
                declarator.children.some((token) => token.type === "="),
            ),
        )) ||
      (node.type === "constructor_declaration" &&
        operands(node).some((child) => child.type === "modifier" && child.text === "static"))
    ) {
      warnings.push(at(lineOf(node), "инициализация класса пока не отображается на схеме"));
    }
  }
  return { methods, warnings };
}

const skipped = new Set(["comment", "empty_statement"]);
const compoundOperators = new Set([
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "&=",
  "|=",
  "^=",
  "<<=",
  ">>=",
  ">>>=",
]);
const keywords: Readonly<Record<string, string>> = {
  local_declaration_statement: "объявление",
  expression_statement: "выражение",
  preproc_if: "#if",
};

function unsupported(node: SyntaxNode, warnings: Diagnostic[]): Step {
  const line = lineOf(node);
  const keyword = keywords[node.type] ?? node.children[0]?.text.trim() ?? node.type;
  warnings.push(at(line, `${keyword} пока не поддерживается`));
  return {
    kind: "unsupported",
    line,
    sourceRange: rangeOf(node),
    keyword,
    firstLine: node.text.split("\n", 1)[0]?.trim() ?? "",
  };
}

function assignment(
  node: SyntaxNode,
  name: string,
  operator: string,
  value: SyntaxNode,
  math: CSharpMathBindings,
): Step | undefined {
  const line = lineOf(node);
  if (operator === "=" && inputExpression(value)) {
    return { kind: "input", line, text: joinText("Ввод ", name) };
  }
  const label = expression(value, math);
  // Составной оператор сохраняет в том числе неявное преобразование к типу переменной.
  return label
    ? { kind: "process", line, text: joinText(name, ` ${operator} `, label) }
    : undefined;
}

function expressionStep(node: SyntaxNode, math: CSharpMathBindings): Step | undefined {
  const [value] = operands(node);
  if (!value) return undefined;
  const line = lineOf(node);
  if (value.type === "assignment_expression") {
    const name = field(value, "left");
    const operator = field(value, "operator").text;
    if (name.type !== "identifier" || (operator !== "=" && !compoundOperators.has(operator))) {
      return undefined;
    }
    return assignment(node, name.text, operator, field(value, "right"), math);
  }
  if (value.type === "prefix_unary_expression" || value.type === "postfix_unary_expression") {
    const [name] = operands(value);
    const operator = value.children.find((child) => child.type === "++" || child.type === "--");
    if (name?.type === "identifier" && operator) {
      return {
        kind: "process",
        line,
        text: joinText(name.text, operator.type === "++" ? " += 1" : " -= 1"),
      };
    }
  }
  if (readLine(value)) return { kind: "input", line, text: joinText("Ввод") };
  const text = outputText(value, math);
  if (text) return { kind: "output", line, text };
  const formatted = standardMathText(value, math);
  return formatted ? { kind: "process", line, text: formatted } : undefined;
}

function localSteps(node: SyntaxNode, warnings: Diagnostic[], math: CSharpMathBindings): Step[] {
  if (node.children.some((child) => child.type === "using" || child.type === "await")) {
    return [unsupported(node, warnings)];
  }
  const declaration = operands(node).find((child) => child.type === "variable_declaration");
  if (!declaration) return [unsupported(node, warnings)];
  const steps: Step[] = [];
  for (const declarator of operands(declaration)) {
    if (declarator.type !== "variable_declarator") continue;
    const name = declarator.childForFieldName("name");
    const parts = operands(declarator);
    if (name && parts.length === 1) continue;
    const value = parts[1];
    const step = name && value && assignment(declarator, name.text, "=", value, math);
    steps.push(
      step ? { ...step, sourceRange: rangeOf(declarator) } : unsupported(declarator, warnings),
    );
  }
  return steps;
}

function convertBody(
  nodes: readonly SyntaxNode[],
  warnings: Diagnostic[],
  math: CSharpMathBindings,
): Step[] {
  let blocks = 2; // «Начало» и «Конец».
  function count(count: number, node: SyntaxNode): void {
    blocks += count;
    if (blocks > limits.blocks) throw new CSharpLimitError(limitMessages.blocks, lineOf(node));
  }
  function body(node: SyntaxNode, depth: number): Step[] {
    return statements(node.type === "block" ? operands(node) : [node], depth);
  }
  function statement(node: SyntaxNode, depth: number): Step[] {
    if (skipped.has(node.type)) return [];
    if (node.type === "block") return body(node, depth + 1);
    if (node.type === "local_declaration_statement") {
      const steps = localSteps(node, warnings, math);
      count(steps.length, node);
      return steps;
    }
    count(1, node);
    const line = lineOf(node);
    if (node.type === "if_statement" || node.type === "while_statement") {
      const conditionNode = field(node, "condition");
      const condition = expression(conditionNode, math);
      if (!condition) return [unsupported(node, warnings)];
      const sourceRange = headerRange(node, ")", conditionNode);
      if (node.type === "while_statement") {
        return [
          {
            kind: "while",
            line,
            sourceRange,
            condition,
            body: body(field(node, "body"), depth + 1),
          },
        ];
      }
      const then = body(field(node, "consequence"), depth + 1);
      const alternative = node.childForFieldName("alternative");
      const step: Step = {
        kind: "if",
        line,
        sourceRange,
        condition,
        then,
        else: alternative ? body(alternative, depth + 1) : [],
      };
      const elseToken = node.children.find((child) => child.type === "else");
      return [withRelatedLines(step, elseLines(elseToken, alternative, ["if_statement"]))];
    }
    const step = node.type === "expression_statement" ? expressionStep(node, math) : undefined;
    return [step ? { ...step, sourceRange: rangeOf(node) } : unsupported(node, warnings)];
  }
  function statements(source: readonly SyntaxNode[], depth: number): Step[] {
    if (depth > limits.depth) {
      const [first] = source;
      throw new CSharpLimitError(limitMessages.depth, first && lineOf(first));
    }
    return source.flatMap((node) => statement(node, depth));
  }
  return statements(nodes, 0);
}

export function convertCSharp(root: SyntaxNode): ConversionResult {
  const tooLong = checkCodeLength(root.text);
  if (tooLong) return { ok: false, errors: [{ message: tooLong }] };
  if (root.hasError) return { ok: false, errors: syntaxErrors(root) };

  const { methods, warnings } = inspectDeclarations(root);
  const topLevel = operands(root).flatMap((node) => {
    if (node.type === "global_statement") return operands(node);
    return node.type.startsWith("preproc_if") ? [node] : [];
  });
  let nodes = topLevel;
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
    nodes = operands(body);
  }
  try {
    const body = convertBody(nodes, warnings, collectCSharpMath(root));
    return { ok: true, program: { body }, warnings };
  } catch (error) {
    if (!(error instanceof CSharpLimitError)) throw error;
    const diagnostic =
      error.line === undefined ? { message: error.message } : at(error.line, error.message);
    return { ok: false, errors: [diagnostic] };
  }
}
