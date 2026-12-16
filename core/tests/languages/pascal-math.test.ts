import { expect, test } from "vitest";
import { convertPascal } from "../../src/languages/pascal.ts";
import { parsePascal } from "../test-support/parse-pascal.ts";
import { plainText } from "../test-support/plain-text.ts";

async function steps(code: string) {
  const result = convertPascal(await parsePascal(code));
  if (!result.ok) throw new Error(result.errors[0]?.message);
  expect(result.warnings).toEqual([]);
  return result.program.body;
}

test("System и Math дают единообразные подписи в присваивании и выводе", async () => {
  const result = await steps(
    [
      "program Demo;",
      "uses Math;",
      "var x, y: real;",
      "begin",
      "  y := System.sQr(Abs(x)) + Math.LogN(2, x);",
      "  writeln('Sqrt(x)', SQRT(x + y), Ceil(x));",
      "end.",
    ].join("\n"),
  );
  expect(result.map((step) => ["text" in step && plainText(step.text), step.kind])).toEqual([
    ["y = (|x|)^{2} + log_{2}(x)", "process"],
    ["Вывод: «Sqrt(x)», √(x + y), ⌈x⌉", "output"],
  ]);
});

test("локальная функция скрывает системную, а System уточняет привязку", async () => {
  const result = await steps(
    [
      "function Abs(x: real): real;",
      "begin Abs := x end;",
      "begin",
      "  y := Abs(x);",
      "  y := System.Abs(Abs(x));",
      "end.",
    ].join("\n"),
  );
  expect(result.map((step) => ["text" in step && plainText(step.text), step.kind])).toEqual([
    ["y = Abs(x)", "predefined"],
    ["y = |Abs(x)|", "predefined"],
  ]);
});

test("функции Pascal форматируются в границе цикла и его выводе", async () => {
  const [loop] = await steps("begin for i := 1 to Abs(n) do writeln(Sqrt(i)) end.");
  if (loop?.kind !== "for") throw new Error("ожидался цикл for");
  expect(plainText(loop.text)).toBe("i от 1 до |n|");
  expect(loop.body.map((step) => "text" in step && plainText(step.text))).toEqual(["Вывод: √i"]);
});
