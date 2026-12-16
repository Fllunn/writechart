import { expect, test } from "vitest";
import { convertCSharp } from "../../src/languages/csharp.ts";
import { parseCSharp } from "../test-support/parse-csharp.ts";
import { plainText } from "../test-support/plain-text.ts";

async function body(code: string) {
  const result = convertCSharp(await parseCSharp(code));
  if (!result.ok) throw new Error(result.errors[0]?.message);
  return result.program.body;
}

test("C# распознаёт using System, псевдонимы и MathF", async () => {
  const result = await body(
    [
      "using System;",
      "using M = global::System.Math;",
      "using S = System;",
      "var x = M.Pow(y: 2, x: a + b);",
      "Console.WriteLine(Math.Abs(Math.Sin(x)));",
      "Console.WriteLine(S.MathF.Log(3f, 2f));",
      "Console.WriteLine(S.MathF.Abs(x: x));",
    ].join("\n"),
  );
  expect(result.map((step) => [step.kind, "text" in step && plainText(step.text)])).toEqual([
    ["process", "x = (a + b)^{2}"],
    ["output", "Вывод: |sin(x)|"],
    ["output", "Вывод: log_{2f}(3f)"],
    ["output", "Вывод: |x|"],
  ]);
});

test("C# форматирует вызов из using static в условии цикла", async () => {
  const [loop] = await body(
    ["using static System.Math;", "while (Sqrt(x) >= 1) Console.WriteLine(Ceiling(x));"].join("\n"),
  );
  if (loop?.kind !== "while") throw new Error("ожидался цикл while");
  expect(plainText(loop.condition)).toBe("√x ≥ 1");
  expect(loop.body.map((step) => "text" in step && plainText(step.text))).toEqual(["Вывод: ⌈x⌉"]);
});

test("переменная Math скрывает стандартный тип, global:: уточняет привязку", async () => {
  const result = await body(
    [
      "using System;",
      "var Math = helper;",
      "var x = Math.Sqrt(a);",
      "var y = global::System.Math.Sqrt(a);",
    ].join("\n"),
  );
  expect(
    result
      .slice(1)
      .map((step) =>
        step.kind === "unsupported" ? step.firstLine : "text" in step && plainText(step.text),
      ),
  ).toEqual(["x = Math.Sqrt(a)", "y = √a"]);
});

test("член класса скрывает функцию из using static", async () => {
  const result = await body(
    [
      "using static System.Math;",
      "class Program {",
      "  static void Main() { var x = Sqrt(a); var y = System.Math.Sqrt(a); }",
      "  static double Sqrt(double v) => v;",
      "}",
    ].join("\n"),
  );
  expect(
    result.map((step) =>
      step.kind === "unsupported" ? step.firstLine : "text" in step && plainText(step.text),
    ),
  ).toEqual(["x = Sqrt(a)", "y = √a"]);
});
