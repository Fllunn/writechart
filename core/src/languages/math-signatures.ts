export type MathNotation =
  | "abs"
  | "sqrt"
  | "cbrt"
  | "power"
  | "square"
  | "ln"
  | "lg"
  | "log2"
  | "log"
  | "log-base-first"
  | "exp"
  | "floor"
  | "ceil"
  | "sin"
  | "cos"
  | "tg"
  | "arcsin"
  | "arccos"
  | "arctg"
  | "factorial";

export interface MathSignature {
  readonly notation: MathNotation;
  /** Число позиционных аргументов или имена параметров в порядке объявления. */
  readonly parameters: number | readonly string[];
}

type Catalog = Readonly<Record<string, readonly MathSignature[] | undefined>>;

const signature = (notation: MathNotation, parameters: MathSignature["parameters"] = 1) => ({
  notation,
  parameters,
});

export const cppMath: Catalog = {
  abs: [signature("abs")],
  fabs: [signature("abs")],
  sqrt: [signature("sqrt")],
  cbrt: [signature("cbrt")],
  pow: [signature("power", 2)],
  log: [signature("ln")],
  log10: [signature("lg")],
  log2: [signature("log2")],
  exp: [signature("exp")],
  floor: [signature("floor")],
  ceil: [signature("ceil")],
  sin: [signature("sin")],
  cos: [signature("cos")],
  tan: [signature("tg")],
  asin: [signature("arcsin")],
  acos: [signature("arccos")],
  atan: [signature("arctg")],
};

export const pythonMath: Catalog = {
  ...cppMath,
  abs: undefined,
  log: [signature("ln"), signature("log", 2)],
  factorial: [signature("factorial")],
};

export const pythonBuiltinMath: Catalog = {
  abs: [signature("abs")],
  pow: [signature("power", ["base", "exp"])],
};

export const pascalSystemMath: Catalog = {
  abs: [signature("abs")],
  sqrt: [signature("sqrt")],
  sqr: [signature("square")],
  ln: [signature("ln")],
  exp: [signature("exp")],
  sin: [signature("sin")],
  cos: [signature("cos")],
  arctan: [signature("arctg")],
};

export const pascalMath: Catalog = {
  power: [signature("power", 2)],
  intpower: [signature("power", 2)],
  log10: [signature("lg")],
  log2: [signature("log2")],
  logn: [signature("log-base-first", 2)],
  floor: [signature("floor")],
  ceil: [signature("ceil")],
  tan: [signature("tg")],
  arcsin: [signature("arcsin")],
  arccos: [signature("arccos")],
};

export const csharpMath: Catalog = {
  Abs: [signature("abs", ["value"])],
  Sqrt: [signature("sqrt", ["d"])],
  Cbrt: [signature("cbrt", ["d"])],
  Pow: [signature("power", ["x", "y"])],
  Log: [signature("ln", ["d"]), signature("log", ["a", "newBase"])],
  Log10: [signature("lg", ["d"])],
  Log2: [signature("log2", ["x"])],
  Exp: [signature("exp", ["d"])],
  Floor: [signature("floor", ["d"])],
  Ceiling: [signature("ceil", ["a"])],
  Sin: [signature("sin", ["a"])],
  Cos: [signature("cos", ["d"])],
  Tan: [signature("tg", ["a"])],
  Asin: [signature("arcsin", ["d"])],
  Acos: [signature("arccos", ["d"])],
  Atan: [signature("arctg", ["d"])],
};

export const csharpMathF: Catalog = {
  ...csharpMath,
  Abs: [signature("abs", ["x"])],
  Sqrt: [signature("sqrt", ["x"])],
  Cbrt: [signature("cbrt", ["x"])],
  Log: [signature("ln", ["x"]), signature("log", ["x", "y"])],
  Log10: [signature("lg", ["x"])],
  Exp: [signature("exp", ["x"])],
  Floor: [signature("floor", ["x"])],
  Ceiling: [signature("ceil", ["x"])],
  Sin: [signature("sin", ["x"])],
  Cos: [signature("cos", ["x"])],
  Tan: [signature("tg", ["x"])],
  Asin: [signature("arcsin", ["x"])],
  Acos: [signature("arccos", ["x"])],
  Atan: [signature("arctg", ["x"])],
};

export function mathSignatures(catalog: Catalog, name: string) {
  return Object.hasOwn(catalog, name) ? catalog[name] : undefined;
}
