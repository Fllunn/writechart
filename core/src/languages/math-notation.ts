import { joinText, type Text } from "../text.ts";
import type { MathNotation, MathSignature } from "./math-signatures.ts";

export interface MathArgument<T> {
  readonly name?: string;
  readonly value: T;
}

export interface MathValue {
  readonly text: Text;
  readonly parenthesized: boolean;
}

const atom = /^(?:[\p{ID_Start}_]\p{ID_Continue}*|\d+(?:\.\d+)?)$/u;
const mark = (text: string): Text => [{ kind: "math", text }];

export function inlineExpression(text: Text): string {
  return text
    .map((part) => {
      switch (part.kind) {
        case "text":
        case "math":
          return part.text;
        case "quoted":
          return `«${part.text}»`;
        case "sup":
          return atom.test(part.text) ? `^${part.text}` : `^(${part.text})`;
        case "sub":
          return `_(${part.text})`;
        case "break":
          return " ";
      }
    })
    .join("");
}

function grouped(value: MathValue): Text {
  return value.parenthesized || atom.test(inlineExpression(value.text))
    ? value.text
    : joinText("(", value.text, ")");
}

const namedNotations: Partial<Record<MathNotation, string>> = {
  ln: "ln",
  lg: "lg",
  sin: "sin",
  cos: "cos",
  tg: "tg",
  arcsin: "arcsin",
  arccos: "arccos",
  arctg: "arctg",
};

function delimited(left: string, value: Text, right: string): Text {
  return joinText(mark(left), value, mark(right));
}

function logarithm(base: MathValue, value: MathValue): Text {
  return joinText(
    "log",
    [{ kind: "sub", text: inlineExpression(base.text) }],
    "(",
    value.text,
    ")",
  );
}

function formatUnary(notation: MathNotation, value: MathValue): Text {
  switch (notation) {
    case "abs":
      return delimited(
        "|",
        value.text.some(
          (part) => (part.kind === "math" || part.kind === "text") && part.text.includes("|"),
        )
          ? joinText("(", value.text, ")")
          : value.text,
        "|",
      );
    case "sqrt":
      return joinText(mark("√"), grouped(value));
    case "cbrt":
      return joinText(mark("∛"), grouped(value));
    case "square":
      return joinText(grouped(value), [{ kind: "sup", text: "2" }]);
    case "log2":
      return logarithm({ text: joinText("2"), parenthesized: false }, value);
    case "exp":
      return joinText("e", [{ kind: "sup", text: inlineExpression(value.text) }]);
    case "floor":
      return delimited("⌊", value.text, "⌋");
    case "ceil":
      return delimited("⌈", value.text, "⌉");
    case "factorial":
      return joinText(grouped(value), mark("!"));
    default:
      return joinText(namedNotations[notation] ?? notation, "(", value.text, ")");
  }
}

function orderArguments<T>(
  parameters: MathSignature["parameters"],
  args: readonly MathArgument<T>[],
): T[] | undefined {
  if (typeof parameters === "number") {
    return args.length === parameters && args.every(({ name }) => name === undefined)
      ? args.map(({ value }) => value)
      : undefined;
  }
  if (args.length !== parameters.length) return undefined;
  const ordered = new Map<number, T>();
  for (const [index, arg] of args.entries()) {
    const target = arg.name === undefined ? index : parameters.indexOf(arg.name);
    if (target < 0 || ordered.has(target)) return undefined;
    ordered.set(target, arg.value);
  }
  return [...ordered].sort(([left], [right]) => left - right).map(([, value]) => value);
}

function format(notation: MathNotation, first: MathValue, second: MathValue | undefined): Text {
  if (!second) return formatUnary(notation, first);
  switch (notation) {
    case "power":
      return joinText(grouped(first), [{ kind: "sup", text: inlineExpression(second.text) }]);
    case "log":
      return logarithm(second, first);
    default:
      return logarithm(first, second);
  }
}

export function formatMathCall<T>(
  signatures: readonly MathSignature[] | undefined,
  args: readonly MathArgument<T>[],
  value: (node: T) => MathValue | undefined,
): Text | undefined {
  for (const sig of signatures ?? []) {
    const ordered = orderArguments(sig.parameters, args);
    if (!ordered) continue;
    const values = ordered.map(value);
    const [first, second] = values;
    if (first && values.every((item) => item !== undefined)) {
      return format(sig.notation, first, second);
    }
  }
  return undefined;
}
