// Перевод выражений Python в математическую запись (таблица спеки flowchart-generation).
import { joinText, joinWith, type Text } from "../text.ts";
import { rewriteExpressionSource } from "./expression-source.ts";
import { formatMathCall, inlineExpression, type MathArgument } from "./math-notation.ts";
import { mathSignatures, pythonBuiltinMath, pythonMath } from "./math-signatures.ts";
import { comprehensionBindings, standardCall, type PythonBindings } from "./python-bindings.ts";
import { field, nodeKey, type SyntaxNode } from "./syntax-node.ts";

const operatorWords: Readonly<Record<string, string>> = {
  "*": "·",
  "%": "mod",
  and: "И",
  or: "ИЛИ",
};

const comparisonOperators: Readonly<Record<string, string>> = {
  "==": "=",
  "!=": "≠",
  "<>": "≠",
  "<=": "≤",
  ">=": "≥",
  "<": "<",
  ">": ">",
  in: "in",
  "not in": "not in",
  is: "is",
  "is not": "is not",
};

const brackets = new Set(["(", "[", "{", ")", "]", "}"]);

/** Сравнение и логика в правой части присваивания — в скобках, чтобы не спутать с `=`. */
const logicalExpressions = new Set(["comparison_operator", "boolean_operator", "not_operator"]);

/** Приоритет бинарных операций Python: больше — связывает сильнее. */
const precedence: Readonly<Record<string, number>> = {
  "|": 1,
  "^": 2,
  "&": 3,
  "<<": 4,
  ">>": 4,
  "+": 5,
  "-": 5,
  "*": 6,
  "/": 6,
  "//": 6,
  "%": 6,
  "@": 6,
  "**": 8,
};

/**
 * Правый операнд составного присваивания нужно взять в скобки: `x -= a - b` → `x = x - (a - b)`,
 * но `s += i ** 2` → `s = s + i²`.
 */
function needsParentheses(right: SyntaxNode, operator: string): boolean {
  if (right.type === "binary_operator") {
    const inner = right.childForFieldName("operator")?.type ?? "";
    return (precedence[inner] ?? 0) <= (precedence[operator] ?? 0);
  }
  return logicalExpressions.has(right.type) || right.type === "conditional_expression";
}

const operands = (node: SyntaxNode) =>
  node.namedChildren.filter((child) => child.type !== "comment");

/** Внутренность строки без кавычек и префикса, как в коде. */
function stringContent(node: SyntaxNode): string {
  return node.children
    .filter((child) => child.type !== "string_start" && child.type !== "string_end")
    .map((child) => child.text)
    .join("");
}

const unwrapParentheses = (node: SyntaxNode) =>
  node.type === "parenthesized_expression" ? (operands(node)[0] ?? node) : node;

/** `left op right`: степень надстрочно, целочисленное деление в ⌊ ⌋, остальное по таблице. */
function binary(
  left: Text,
  operator: string,
  right: SyntaxNode,
  bindings: PythonBindings,
  wrapRight = false,
): Text {
  if (operator === "**") {
    const exponent = inlineExpression(expression(unwrapParentheses(right), bindings));
    const base = left.some(({ kind }) => kind === "sup" || kind === "sub" || kind === "math")
      ? joinText("(", left, ")")
      : left;
    return joinText(base, [{ kind: "sup", text: exponent }]);
  }
  const formatted = expression(right, bindings);
  const rightText =
    wrapRight && needsParentheses(right, operator) ? joinText("(", formatted, ")") : formatted;
  if (operator === "//") return joinText("⌊", left, " / ", rightText, "⌋");
  return joinText(left, ` ${operatorWords[operator] ?? operator} `, rightText);
}

function argument(node: SyntaxNode, render: (node: SyntaxNode) => Text): Text {
  if (node.type === "keyword_argument") {
    return joinText(field(node, "name").text, "=", render(field(node, "value")));
  }
  return render(node);
}

function callMath(node: SyntaxNode, bindings: PythonBindings): Text | undefined {
  const standard = standardCall(node, bindings);
  if (typeof standard !== "object") return undefined;
  const signatures = mathSignatures(
    standard.module === "math" ? pythonMath : pythonBuiltinMath,
    standard.name,
  );
  const list = field(node, "arguments");
  if (!signatures || list.type !== "argument_list") return undefined;
  const args: MathArgument<SyntaxNode>[] = [];
  for (const arg of operands(list)) {
    if (arg.type === "list_splat" || arg.type === "dictionary_splat") return undefined;
    args.push(
      arg.type === "keyword_argument"
        ? { name: field(arg, "name").text, value: field(arg, "value") }
        : { value: arg },
    );
  }
  return formatMathCall(signatures, args, (value) => ({
    text: expression(value, bindings),
    parenthesized: value.type === "parenthesized_expression",
  }));
}

const comprehensions = new Set([
  "generator_expression",
  "list_comprehension",
  "set_comprehension",
  "dictionary_comprehension",
]);

function replaceMath(part: SyntaxNode, bindings: PythonBindings): Text | null | undefined {
  if (part.type === "lambda" || part.type === "string") return null;
  if (comprehensions.has(part.type)) return mathInComprehension(part, bindings) ?? null;
  return part.type === "call" ? callMath(part, bindings) : undefined;
}

function mathInComprehension(node: SyntaxNode, bindings: PythonBindings): Text | undefined {
  const local = comprehensionBindings(node, bindings);
  const clause = node.namedChildren.find(({ type }) => type === "for_in_clause");
  const firstIterable = clause?.childForFieldName("right");
  const firstKey = firstIterable && nodeKey(firstIterable);
  return rewriteExpressionSource(node, (part) => {
    if (part === node) return undefined;
    // Внешний итерируемый объект вычисляется до привязки переменных генератора.
    if (firstKey === nodeKey(part)) return mathInSource(part, bindings) ?? null;
    return replaceMath(part, local);
  });
}

export function mathInSource(node: SyntaxNode, bindings: PythonBindings): Text | undefined {
  return rewriteExpressionSource(node, (part) => replaceMath(part, bindings));
}

/** Выражение в математической записи. */
export function expression(node: SyntaxNode, bindings: PythonBindings): Text {
  const render = (part: SyntaxNode) => expression(part, bindings);
  switch (node.type) {
    case "parenthesized_expression":
      return joinText("(", render(unwrapParentheses(node)), ")");
    case "binary_operator":
    case "boolean_operator":
      return binary(
        render(field(node, "left")),
        field(node, "operator").type,
        field(node, "right"),
        bindings,
      );
    case "comparison_operator":
      return joinWith(
        node.children
          .filter((child) => child.type !== "comment")
          .map((child) => {
            const operator = comparisonOperators[child.type];
            return operator === undefined ? render(child) : joinText(operator);
          }),
        " ",
      );
    case "not_operator":
      return joinText("НЕ ", render(field(node, "argument")));
    case "unary_operator":
      return joinText(field(node, "operator").type, render(field(node, "argument")));
    case "true":
      return joinText("истина");
    case "false":
      return joinText("ложь");
    case "string":
      return [{ kind: "quoted", text: stringContent(node) }];
    case "concatenated_string":
      return [{ kind: "quoted", text: operands(node).map(stringContent).join("") }];
    case "call": {
      const args = field(node, "arguments");
      if (args.type !== "argument_list") return mathInSource(node, bindings) ?? joinText(node.text);
      return (
        callMath(node, bindings) ??
        joinText(
          render(field(node, "function")),
          "(",
          joinWith(
            operands(args).map((arg) => argument(arg, render)),
            ", ",
          ),
          ")",
        )
      );
    }
    case "attribute":
      return joinText(render(field(node, "object")), ".", field(node, "attribute").text);
    case "subscript": {
      const [value, ...indexes] = operands(node);
      return joinText(value ? render(value) : "", "[", joinWith(indexes.map(render), ", "), "]");
    }
    case "list":
    case "tuple":
    case "set":
    case "expression_list":
    case "pattern_list":
    case "tuple_pattern":
    case "list_pattern": {
      const open = node.children[0]?.type ?? "";
      const close = node.children.at(-1)?.type ?? "";
      return joinText(
        brackets.has(open) ? open : "",
        joinWith(operands(node).map(render), ", "),
        brackets.has(close) ? close : "",
      );
    }
    default:
      // Имена, числа и всё, чего нет в таблице, — как в коде, пробелы схлопнуты.
      return mathInSource(node, bindings) ?? joinText(node.text.replace(/\s+/g, " "));
  }
}

/** `a = b`, `a = b = c`, `x: int = 5` → `x = 5`, `flag = a == b` → `flag = (a = b)`. */
export function assignment(node: SyntaxNode, bindings: PythonBindings): Text {
  const right = node.childForFieldName("right");
  if (!right) return joinText(node.text);
  const left = expression(field(node, "left"), bindings);
  if (right.type === "assignment") return joinText(left, " = ", assignment(right, bindings));
  const rightText = expression(right, bindings);
  const value = logicalExpressions.has(right.type) ? joinText("(", rightText, ")") : rightText;
  return joinText(left, " = ", value);
}

/** `x += 1` → `x = x + 1`. */
export function augmentedAssignment(node: SyntaxNode, bindings: PythonBindings): Text {
  const left = expression(field(node, "left"), bindings);
  const operator = field(node, "operator").type.slice(0, -1);
  return joinText(left, " = ", binary(left, operator, field(node, "right"), bindings, true));
}

/** Аргументы `print`: строки в «ёлочках», f-строка делится на текст и выражения, именованные пропускаются. */
export function printArguments(argumentList: SyntaxNode, bindings: PythonBindings): Text[] {
  return operands(argumentList)
    .filter((node) => node.type !== "keyword_argument")
    .flatMap((node): Text[] => {
      if (
        node.type !== "string" ||
        !node.children.some((child) => child.type === "interpolation")
      ) {
        return [expression(node, bindings)];
      }
      return node.children.flatMap((child): Text[] => {
        if (child.type === "string_content") return [[{ kind: "quoted", text: child.text }]];
        if (child.type === "interpolation")
          return [expression(field(child, "expression"), bindings)];
        return [];
      });
    });
}
