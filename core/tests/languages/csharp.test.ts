import { expect, test } from "vitest";
import { flowchart } from "../../src/flowchart.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { convertCSharp } from "../../src/languages/csharp.ts";
import { layout } from "../../src/layout/layout.ts";
import { limitMessages, limits } from "../../src/limits.ts";
import type { Step } from "../../src/structure.ts";
import type { Text } from "../../src/text.ts";
import { parseCSharp } from "../test-support/parse-csharp.ts";

async function convert(code: string) {
  const result = convertCSharp(await parseCSharp(code));
  if (!result.ok) throw new Error(result.errors.map(({ message }) => message).join("\n"));
  return result;
}

const text = (parts: Text) =>
  parts
    .map((part) => {
      if (part.kind === "quoted") return `«${part.text}»`;
      return part.kind === "break" ? "\n" : part.text;
    })
    .join("");

function labels(steps: readonly Step[]) {
  return steps.map((step) => ("text" in step ? [step.kind, text(step.text)] : [step.kind]));
}

test("инструкции верхнего уровня: ввод, присваивания и вывод", async () => {
  const { program, warnings } = await convert(`using System;
string name = Console.ReadLine();
name = name + "!";
int a = 1, b, c = 2;
b = a + c;
Console.WriteLine("Готово");
Console.WriteLine(name);
Console.WriteLine((a + b) * c);
`);
  expect(warnings).toEqual([]);
  expect(labels(program.body)).toEqual([
    ["input", "Ввод name"],
    ["process", "name = name + «!»"],
    ["process", "a = 1"],
    ["process", "c = 2"],
    ["process", "b = a + c"],
    ["output", "Вывод: «Готово»"],
    ["output", "Вывод: name"],
    ["output", "Вывод: (a + b) * c"],
  ]);
});

test.each(["namespace Demo; class Program { CODE }", "namespace Demo { class Program { CODE } }"])(
  "выбирает Main внутри %s",
  async (wrapper) => {
    const root = await parseCSharp(
      wrapper.replace(
        "CODE",
        `
static int hidden = 99;
static void Main() {
  int n = int.Parse(System.Console.ReadLine());
  Console.WriteLine(n);
}
static void Helper() { Console.WriteLine("не выводить"); }
`,
      ),
    );
    const result = flowchart(root, { language: "csharp" });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([
      { line: 2, message: expect.stringContaining("инициализация класса") },
    ]);
    expect(result.sheets?.[0]?.svg).toContain("Ввод n");
    expect(result.sheets?.[0]?.svg).toContain("Вывод: n");
    expect(result.sheets?.[0]?.svg).not.toContain("не выводить");
  },
);

test("сохраняет ветви, последовательность тела while и скобки в условии", async () => {
  const { program, warnings } = await convert(`int i = 0, sum = 0, n = 10;
while (i < n) {
  if ((i + 1) % 2 == 0) sum = sum + i;
  else Console.WriteLine(i);
  i += 1;
}
`);
  expect(warnings).toEqual([]);
  const loop = program.body[3];
  if (loop?.kind !== "while") throw new Error("Ожидался цикл while");
  expect(text(loop.condition)).toBe("i < n");
  expect(labels(loop.body)).toEqual([["if"], ["process", "i += 1"]]);
  const decision = loop.body[0];
  if (decision?.kind !== "if") throw new Error("Ожидалось ветвление if");
  expect(text(decision.condition)).toBe("(i + 1) % 2 = 0");
  expect(labels(decision.then)).toEqual([["process", "sum = sum + i"]]);
  expect(labels(decision.else)).toEqual([["output", "Вывод: i"]]);
});

test("неподдерживаемая инструкция даёт один блок между соседними шагами", async () => {
  const { program, warnings } = await convert(
    "int n = 0;\nswitch (n) { case 0: n = 42; break; }\nConsole.WriteLine(n);",
  );
  expect(program.body.map(({ kind }) => kind)).toEqual(["process", "unsupported", "output"]);
  expect(warnings).toEqual([{ line: 2, message: "Строка 2: switch пока не поддерживается" }]);
});

test("объявление класса без тела не мешает инструкциям верхнего уровня", async () => {
  const { program, warnings } = await convert("Console.WriteLine(1); class Empty;");
  expect(labels(program.body)).toEqual([["output", "Вывод: 1"]]);
  expect(warnings).toEqual([]);
});

test("скрытые вызовы и изменения состояния не становятся обычными подписями", async () => {
  const { program, warnings } = await convert(`int n = 0;
Console.WriteLine(++n);
if (Check()) n = 2;
n += n + 1;
`);
  expect(labels(program.body)).toEqual([
    ["process", "n = 0"],
    ["unsupported"],
    ["unsupported"],
    ["process", "n += n + 1"],
  ]);
  expect(warnings.map(({ line }) => line)).toEqual([2, 3]);
});

test.each([
  "class A { static void Main() {} } class B { static void Main() {} }",
  "class A { static void Main(string[] args) {} }",
  "class A { void Main() {} }",
  "class A { static void Main<T>() {} }",
  "class A {}",
])("программа без однозначной поддерживаемой точки входа: %s", async (code) => {
  const result = flowchart(await parseCSharp(code), { language: "csharp" });
  expect(result.sheets).toBeNull();
  expect(result.errors[0]?.message).toContain("Main");
});

test.each([
  "int n = 1;\nn = 2\nConsole.WriteLine(n);",
  "int n = 1;\nint x = 2\nint y = n + x;",
  "int n = 1;\nConsole.WriteLine(n)",
])("ошибка синтаксиса остаётся на второй строке: %s", async (code) => {
  const result = flowchart(await parseCSharp(code), { language: "csharp" });
  expect(result.sheets).toBeNull();
  expect(result.errors).toEqual([{ line: 2, message: "Строка 2: не хватает «;»" }]);
});

test.each([
  "int n = 0;\nwhile (n < 2) {\n  n += 1\n}",
  "int n = 1;\nif (n > 0) {\n  Console.WriteLine(n)\n}\nConsole.WriteLine(n);",
])("ошибка перед закрывающей скобкой указывает на оператор: %s", async (code) => {
  const result = flowchart(await parseCSharp(code), { language: "csharp" });
  expect(result.sheets).toBeNull();
  expect(result.errors).toEqual([{ line: 3, message: "Строка 3: не хватает «;»" }]);
});

test("учитывает два терминатора в лимите числа блоков", async () => {
  const atLimit = "n = 1;".repeat(limits.blocks - 2);
  expect((await convert(atLimit)).program.body).toHaveLength(limits.blocks - 2);
  expect(convertCSharp(await parseCSharp(atLimit + "n = 2;"))).toMatchObject({
    ok: false,
    errors: [{ message: expect.stringContaining(limitMessages.blocks) }],
  });
});

test("контролирует вложенность и длину кода до раскладки", async () => {
  const nested = (depth: number) => "if (true) {".repeat(depth) + "n = 1;" + "}".repeat(depth);
  expect(convertCSharp(await parseCSharp(nested(limits.depth))).ok).toBe(true);
  expect(convertCSharp(await parseCSharp(nested(limits.depth + 1)))).toMatchObject({
    ok: false,
    errors: [{ message: expect.stringContaining(limitMessages.depth) }],
  });
  const atLimit = "//" + "x".repeat(limits.codeLength - 2);
  expect(convertCSharp(await parseCSharp(atLimit)).ok).toBe(true);
  expect(convertCSharp(await parseCSharp(atLimit + "x"))).toEqual({
    ok: false,
    errors: [{ message: limitMessages.codeLength }],
  });
});

const examples = {
  sequence: "int n = int.Parse(Console.ReadLine()); int sum = n + 1; Console.WriteLine(sum);",
  branch: "int n = 0; if (n >= 0) Console.WriteLine(n); else Console.WriteLine(-n);",
  loop: "int i = 1; while (i <= 5) { Console.WriteLine(i); i += 1; }",
};

test.each(Object.entries(examples))("ГОСТ и эталонный SVG: %s", async (name, code) => {
  const { program, warnings } = await convert(code);
  expect(warnings).toEqual([]);
  expect(gostCheck(layout(program))).toEqual([]);
  const result = flowchart(await parseCSharp(code), { language: "csharp" });
  expect(result.errors).toEqual([]);
  await expect(`${result.sheets?.[0]?.svg ?? ""}\n`).toMatchFileSnapshot(
    `../__snapshots__/csharp-${name}.svg`,
  );
});
