import { expect, test } from "vitest";
import { convertCpp } from "../../src/languages/cpp.ts";
import { parseCpp } from "../test-support/parse-cpp.ts";
import { plainText } from "../test-support/plain-text.ts";

async function program(code: string) {
  const result = convertCpp(await parseCpp(code));
  if (!result.ok) throw new Error(result.errors[0]?.message);
  return result.program.body;
}

test("C++ учитывает прямой импорт и псевдоним стандартного пространства имён", async () => {
  const result = convertCpp(
    await parseCpp(
      [
        "#include <cmath>",
        "using std::sqrt;",
        "namespace m = std;",
        "int main() {",
        "  double x = sqrt(a+b) + m::pow(a, 2);",
        '  std::cout << "¿я🙂 sqrt(a)" << m::log2(x) << std::endl;',
        "}",
      ].join("\n"),
    ),
  );
  if (!result.ok) throw new Error(result.errors[0]?.message);
  expect(result.warnings).toEqual([]);
  expect(result.program.body.map((step) => "text" in step && plainText(step.text))).toEqual([
    "double x = √(a + b) + a^{2}",
    'Вывод "¿я🙂 sqrt(a)", log_{2}(x)',
  ]);
});

test("C++ сохраняет вызов при скрытии стандартной функции", async () => {
  const body = await program(
    [
      "#include <cmath>",
      "using namespace std;",
      "int main() {",
      "  double x = sqrt(a);",
      "  { int (*sqrt)(int) = callback; x = sqrt(a); }",
      "  x = sqrt(a);",
      "}",
    ].join("\n"),
  );
  expect(body.map((step) => "text" in step && plainText(step.text))).toEqual([
    "double x = √a",
    "int (*sqrt)(int) = callback",
    "x = sqrt(a)",
    "x = √a",
  ]);
});

test("глобальная функция становится стандартной при известном заголовке C", async () => {
  const body = await program(
    ["#include <math.h>", "int main() { while (sqrt(a) < b) std::cout << ::log(a); }"].join("\n"),
  );
  const [loop] = body;
  if (loop?.kind !== "while") throw new Error("ожидался цикл while");
  expect(plainText(loop.condition)).toBe("√a < b");
  expect(loop.body.map((step) => "text" in step && plainText(step.text))).toEqual(["Вывод ln(a)"]);
});

test("одноимённая функция программы и неизвестный вызов сохраняют запись", async () => {
  const body = await program(
    ["int abs(int n) { return n; }", "int main() { x = abs(a); y = other::sqrt(x); }"].join("\n"),
  );
  expect(body.map((step) => [step.kind, "text" in step && plainText(step.text)])).toEqual([
    ["predefined", "x = abs(a)"],
    ["process", "y = other::sqrt(x)"],
  ]);
});
