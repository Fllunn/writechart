import type { Step } from "../structure.ts";
import { joinText } from "../text.ts";
import { field, type SyntaxNode } from "./syntax-node.ts";

/** Исходный текст узла без крайних пробелов; нет узла — пустая строка. */
export const sourceText = (node: SyntaxNode | null) => node?.text.trim() ?? "";
export const withoutSemicolon = (text: string) => text.replace(/;$/, "").trimEnd();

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
    const operand = field(head, "right");
    // `endl` только переводит строку: в блок вывода он не попадает.
    if (operator === ">>" || streamName(operand) !== "endl") operands.push(sourceText(operand));
    head = field(head, "left");
  }
  const name = streamName(head);
  const text = operands.reverse().join(", ");
  if (name === "cin" && operator === ">>")
    return { kind: "input", line, text: joinText("Ввод ", text) };
  if (name === "cout" && operator === "<<")
    return { kind: "output", line, text: text ? joinText("Вывод ", text) : joinText("Вывод") };
  return undefined;
}

/** Вызов функции программы в любом месте инструкции, в том числе внутри операнда или аргумента. */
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

/** Инструкция-выражение или объявление → ввод, вывод, процесс или предопределённый процесс. */
export function expressionStep(
  node: SyntaxNode,
  line: number,
  functions: ReadonlySet<string>,
): Step | undefined {
  if (node.type === "expression_statement") {
    const expression = node.namedChildren.find(({ type }) => type !== "comment");
    if (!expression) return undefined;
    const io = stream(expression, line);
    if (io) return io;
  }
  return {
    kind: callsFunction(node, functions) ? "predefined" : "process",
    line,
    text: joinText(withoutSemicolon(sourceText(node))),
  };
}
