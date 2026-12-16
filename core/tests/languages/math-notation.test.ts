import { expect, test } from "vitest";
import {
  cppMath,
  csharpMath,
  pascalMath,
  pythonBuiltinMath,
  pythonMath,
} from "../../src/languages/math-signatures.ts";
import { formatMathCall } from "../../src/languages/math-notation.ts";
import { joinText } from "../../src/text.ts";
import { plainText } from "../test-support/plain-text.ts";

const display = (text: string) => ({ text: joinText(text), parenthesized: false });

test.each([
  ["fabs", "|x|"],
  ["sqrt", "√x"],
  ["cbrt", "∛x"],
  ["log", "ln(x)"],
  ["log10", "lg(x)"],
  ["log2", "log_{2}(x)"],
  ["exp", "e^{x}"],
  ["floor", "⌊x⌋"],
  ["ceil", "⌈x⌉"],
  ["sin", "sin(x)"],
  ["cos", "cos(x)"],
  ["tan", "tg(x)"],
  ["asin", "arcsin(x)"],
  ["acos", "arccos(x)"],
  ["atan", "arctg(x)"],
  ["factorial", "x!"],
])("запись стандартной функции %s", (name, expected) => {
  const given = formatMathCall(pythonMath[name], [{ value: "x" }], display);
  expect(given && plainText(given)).toBe(expected);
});

test("квадратные корни, степени и факториалы сохраняют группировку", () => {
  const square = formatMathCall(cppMath["pow"], [{ value: "a + b" }, { value: "2" }], display);
  expect(square && plainText(square)).toBe("(a + b)^{2}");
  const factorial = formatMathCall(pythonMath["factorial"], [{ value: "x!" }], display);
  expect(factorial && plainText(factorial)).toBe("(x!)!");
  const root = formatMathCall(pythonMath["sqrt"], [{ value: "a + b" }], display);
  expect(root && plainText(root)).toBe("√(a + b)");
});

test("порядок аргументов определяется по сигнатуре языка", () => {
  const logarithm = formatMathCall(
    pascalMath["logn"],
    [{ value: "a + b" }, { value: "x" }],
    display,
  );
  expect(logarithm && plainText(logarithm)).toBe("log_{a + b}(x)");
  const power = formatMathCall(
    csharpMath["Pow"],
    [
      { name: "y", value: "n + 1" },
      { name: "x", value: "a" },
    ],
    display,
  );
  expect(power && plainText(power)).toBe("a^{n + 1}");
});

test("обрабатываются только подходящие параметры стандартного вызова", () => {
  expect(
    formatMathCall(
      pythonBuiltinMath["pow"],
      [{ value: "x" }, { value: "n" }, { value: "m" }],
      display,
    ),
  ).toBeUndefined();
  expect(
    formatMathCall(
      csharpMath["Pow"],
      [
        { name: "x", value: "x" },
        { name: "x", value: "2" },
      ],
      display,
    ),
  ).toBeUndefined();
  expect(formatMathCall(pythonMath["sqrt"], [{ name: "x", value: "x" }], display)).toBeUndefined();
});
