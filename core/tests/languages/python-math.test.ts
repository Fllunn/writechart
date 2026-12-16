import { expect, test } from "vitest";
import { convertPython } from "../../src/languages/python.ts";
import { parsePython } from "../test-support/parse-python.ts";
import { plainText } from "../test-support/plain-text.ts";

async function lastStep(code: string) {
  const result = convertPython(await parsePython(code));
  if (!result.ok) throw new Error(result.errors[0]?.message);
  const step = result.program.body.at(-1);
  if (!step || !("text" in step)) throw new Error("ожидался блок с выражением");
  return [step.kind, plainText(step.text)];
}

test.each([
  ["y = abs(a - b) // 2", "process", "y = ⌊|a - b| / 2⌋"],
  ["import math as m\ny = m.sqrt(pow(x, 2) + pow(y, 2))", "process", "y = √(x^{2} + y^{2})"],
  ["from math import log as lg\ny = lg(x, a + b)", "process", "y = log_{a + b}(x)"],
  ["y = pow(exp=2, base=a + b)", "process", "y = (a + b)^{2}"],
  ["y = pow(a, 2, 5)", "process", "y = pow(a, 2, 5)"],
  ["from math import sqrt as root\ny = root(*x)", "process", "y = root(*x)"],
  ["def abs(x):\n    return x\ny = abs(x)", "predefined", "y = abs(x)"],
  ["import math as m\nm = helper\ny = m.sqrt(x)", "predefined", "y = m.sqrt(x)"],
  [
    "import math\nimport math as m\nm.sqrt = my_root\ny = math.sqrt(x)",
    "predefined",
    "y = math.sqrt(x)",
  ],
  ["if enabled:\n    from math import sqrt\ny = sqrt(x)", "predefined", "y = sqrt(x)"],
  ["print('abs(a)', abs(a))", "output", "Вывод: «abs(a)», |a|"],
  ["print(f'abs(x) = {abs(x)}')", "output", "Вывод: «abs(x) = », |x|"],
  ["y = abs(abs(x))", "process", "y = |(|x|)|"],
  ["import math\ny = [math.sqrt(x) for x in values]", "process", "y = [√x for x in values]"],
  ["y = [abs(x) for abs in handlers]", "process", "y = [abs(x) for abs in handlers]"],
])("%s → %s %s", async (code, kind, expected) => {
  expect(await lastStep(code)).toEqual([kind, expected]);
});

test("цикл сохраняет операторы и форматирует математический вызов", async () => {
  const result = convertPython(await parsePython("while abs(a) <= 5:\n    print(abs(a))"));
  if (!result.ok) throw new Error(result.errors[0]?.message);
  const loop = result.program.body[0];
  expect(loop?.kind === "while" ? plainText(loop.condition) : undefined).toBe("|a| ≤ 5");
});
