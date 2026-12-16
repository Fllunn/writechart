import type { Step } from "../structure.ts";
import { joinText, joinWith, type Text } from "../text.ts";
import type { CppMath } from "./cpp-math.ts";
import { field, type SyntaxNode } from "./syntax-node.ts";

/** Исходный текст узла без крайних пробелов; нет узла — пустая строка. */
export const sourceText = (node: SyntaxNode | null) => node?.text.trim() ?? "";
export const withoutSemicolon = (text: string) => text.replace(/;$/, "").trimEnd();

export function cppLabel(node: SyntaxNode | null, math: CppMath, statement = false): Text {
  const formatted = node && math(node);
  if (!formatted)
    return joinText(statement ? withoutSemicolon(sourceText(node)) : sourceText(node));
  const last = formatted.at(-1);
  return statement && last?.kind === "text"
    ? joinText(formatted.slice(0, -1), withoutSemicolon(last.text))
    : formatted;
}

function streamName(node: SyntaxNode): string | undefined {
  if (node.type === "identifier") return node.text;
  if (node.type === "qualified_identifier" && node.childForFieldName("scope")?.text === "std") {
    return node.childForFieldName("name")?.text;
  }
  return undefined;
}

function stream(expression: SyntaxNode, line: number, math: CppMath): Step | undefined {
  if (expression.type !== "binary_expression") return undefined;
  const operator = field(expression, "operator").type;
  if (operator !== "<<" && operator !== ">>") return undefined;
  const operands: Text[] = [];
  let head = expression;
  while (head.type === "binary_expression" && field(head, "operator").type === operator) {
    const operand = field(head, "right");
    // `endl` только переводит строку: в блок вывода он не попадает.
    if (operator === ">>" || streamName(operand) !== "endl") operands.push(cppLabel(operand, math));
    head = field(head, "left");
  }
  const name = streamName(head);
  const text = joinWith(operands.reverse(), ", ");
  if (name === "cin" && operator === ">>")
    return { kind: "input", line, text: joinText("Ввод ", text) };
  if (name === "cout" && operator === "<<")
    return {
      kind: "output",
      line,
      text: text.length ? joinText("Вывод ", text) : joinText("Вывод"),
    };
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
  math: CppMath,
): Step | undefined {
  if (node.type === "expression_statement") {
    const expression = node.namedChildren.find(({ type }) => type !== "comment");
    if (!expression) return undefined;
    const io = stream(expression, line, math);
    if (io) return io;
  }
  return {
    kind: callsFunction(node, functions) ? "predefined" : "process",
    line,
    text: cppLabel(node, math, true),
  };
}
