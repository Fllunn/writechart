import type { Diagnostic, Step } from "../structure.ts";
import { joinText } from "../text.ts";
import {
  expression,
  inputExpression,
  operands,
  outputText,
  readLine,
  standardMathText,
} from "./csharp-expressions.ts";
import type { CSharpMathBindings } from "./csharp-math-bindings.ts";
import { lineDiagnostic as at, lineOf } from "./conversion.ts";
import { field, rangeOf, type SyntaxNode } from "./syntax-node.ts";

export interface Bindings extends CSharpMathBindings {
  readonly helpers: ReadonlySet<string>;
}
function isHelper(node: SyntaxNode, bindings: Bindings) {
  return (
    node.type === "invocation_expression" && bindings.helpers.has(field(node, "function").text)
  );
}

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

export function unsupported(node: SyntaxNode, warnings: Diagnostic[]): Step {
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
  math: Bindings,
): Step | undefined {
  const line = lineOf(node);
  if (operator === "=" && inputExpression(value)) {
    return { kind: "input", line, text: joinText("Ввод ", name) };
  }
  if (isHelper(value, math))
    return { kind: "predefined", line, text: joinText(name, " ", operator, " ", value.text) };
  const label = expression(value, math);
  // Составной оператор сохраняет в том числе неявное преобразование к типу переменной.
  return label
    ? { kind: "process", line, text: joinText(name, ` ${operator} `, label) }
    : undefined;
}

export function expressionStep(node: SyntaxNode, math: Bindings): Step | undefined {
  const [value] = operands(node);
  if (!value) return undefined;
  const line = lineOf(node);
  if (value.type === "assignment_expression") {
    const name = field(value, "left");
    const operator = field(value, "operator").text;
    if (
      !["identifier", "element_access_expression"].includes(name.type) ||
      (operator !== "=" && !compoundOperators.has(operator))
    ) {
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
  if (isHelper(value, math)) return { kind: "predefined", line, text: joinText(value.text) };
  if (readLine(value)) return { kind: "input", line, text: joinText("Ввод") };
  const text = outputText(value, math);
  if (text) return { kind: "output", line, text };
  const formatted = standardMathText(value, math);
  return formatted ? { kind: "process", line, text: formatted } : undefined;
}

export function localSteps(node: SyntaxNode, warnings: Diagnostic[], math: Bindings): Step[] {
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
