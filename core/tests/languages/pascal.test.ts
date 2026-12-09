import { describe, expect, test } from "vitest";
import { flowchart } from "../../src/flowchart.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { convertPascal } from "../../src/languages/pascal.ts";
import { layout } from "../../src/layout/layout.ts";
import { limits } from "../../src/limits.ts";
import { parsePascal } from "../test-support/parse-pascal.ts";
import { parsePython } from "../test-support/parse-python.ts";
import { plainText } from "../test-support/plain-text.ts";

async function convert(code: string) {
  return convertPascal(await parsePascal(code));
}

async function bodyOf(code: string) {
  const result = await convert(code);
  if (!result.ok) throw new Error(result.errors.map(({ message }) => message).join("\n"));
  expect(result.warnings).toEqual([]);
  return result.program.body;
}

const build = async (code: string) => flowchart(await parsePascal(code), { language: "pascal" });

test("заголовок, объявления, комментарии и составные блоки не добавляют фигур", async () => {
  const body = await bodyOf(`PROGRAM Demo;
var n, i: integer;
BEGIN
  ReadLn(n, i);
  { пропустить }
  begin n := (n + 1) div -2; i := i + 1 end;
  WriteLn('It''s OK', n, i)
END.`);
  expect(body.map((node) => node.kind)).toEqual(["input", "process", "process", "output"]);
  expect(body.flatMap((node) => ("text" in node ? [plainText(node.text)] : []))).toEqual([
    "Ввод n, i",
    "n = (n + 1) div -2",
    "i = i + 1",
    "Вывод: «It's OK», n, i",
  ]);
  expect(body.map((node) => node.line)).toEqual([4, 6, 6, 7]);
  expect(await bodyOf("begin {комментарий} end.")).toEqual([]);
  expect(await bodyOf("begin read(x); write(x); readln; writeln end.")).toMatchObject([
    { kind: "input", text: [{ kind: "text", text: "Ввод x" }] },
    { kind: "output", text: [{ kind: "text", text: "Вывод: x" }] },
    { kind: "input", text: [{ kind: "text", text: "Ввод" }] },
    { kind: "output", text: [{ kind: "text", text: "Вывод" }] },
  ]);
});

test("else относится к ближайшему if", async () => {
  const [outer] = await bodyOf("begin if x > 0 then if x <> 1 then write(x) else writeln end.");
  expect(outer).toMatchObject({
    kind: "if",
    else: [],
    then: [{ kind: "if", then: [{ kind: "output" }], else: [{ kind: "output" }] }],
  });
});

test("вложенная ветка и следующие шаги входят в тело цикла", async () => {
  const [loop] = await bodyOf(`begin
  while i <= n do begin
    if (i mod 2 = 0) And Not False then s := s + i;
    i := i + 1
  end
end.`);
  expect(loop).toMatchObject({
    kind: "while",
    condition: [{ kind: "text", text: "i ≤ n" }],
    body: [
      {
        kind: "if",
        condition: [{ kind: "text", text: "(i mod 2 = 0) И НЕ ложь" }],
        then: [{ kind: "process" }],
        else: [],
      },
      { kind: "process" },
    ],
  });
});

test("ошибка в третьей строке возвращает диагностику без SVG", async () => {
  const result = await build("begin\n  x := 1;\n  if x > 0 writeln(x)\nend.");
  expect(result.sheets).toBeNull();
  expect(result.errors[0]).toMatchObject({ line: 3 });
});

test.each([
  ["a or b = c", "(a ИЛИ b) = c"],
  ["a = b and c", "a = (b И c)"],
  ["not a = b", "(НЕ a) = b"],
  ["(a = b) and c", "(a = b) И c"],
])("подпись сохраняет группировку условия %s", async (condition, caption) => {
  const [decision] = await bodyOf(
    `var a, b, c: boolean; begin if ${condition} then writeln(0) end.`,
  );
  expect(decision?.kind === "if" && plainText(decision.condition)).toBe(caption);
});

test.each([
  ["begin\n  x := 1;\n  x :=\nend.", 3, /синтаксическая ошибка/],
  ["begin\n  x := 1;\n  if x > 0 then\n    x := 2", 4, /не хватает «end»/],
  ["var x: integer;\n    y: integer = 7;\nbegin end.", 2, /не поддерживается/],
  ["program Demo;\nprocedure P; forward;\nbegin end.", 2, /не поддерживается/],
])("диагностика указывает строку проблемной конструкции %#", async (code, line, message) => {
  const result = await build(code);
  expect(result.sheets).toBeNull();
  expect(result.errors[0]?.line).toBe(line);
  expect(result.errors[0]?.message).toMatch(message);
});

test("50 вложенных циклов допустимы, 51 даёт ошибку лимита", async () => {
  const program = (depth: number) => `begin ${"while x > 0 do ".repeat(depth)}x := 0 end.`;
  expect((await convert(program(limits.depth))).ok).toBe(true);
  expect(await convert(program(limits.depth + 1))).toMatchObject({
    ok: false,
    errors: [{ message: expect.stringContaining("больше 50 уровней") }],
  });
});

test("неподдерживаемый оператор остаётся одним шагом между соседями", async () => {
  const result = await convert("begin\nx := 0;\nwith item do x := 3;\nwriteln(x)\nend.");
  expect(result).toMatchObject({
    ok: true,
    program: {
      body: [
        { kind: "process" },
        { kind: "unsupported", keyword: "with", line: 3 },
        { kind: "output" },
      ],
    },
    warnings: [{ line: 3, message: "Строка 3: with пока не поддерживается" }],
  });
});

test.each([
  ["procedure P; forward;\nbegin end.", /не поддерживается/],
  ["var x: array[1..2] of integer;\nbegin end.", /не поддерживается/],
  ["var x: integer = 7;\nbegin end.", /не поддерживается/],
  ["begin {$IFDEF DEBUG} writeln(1); {$ENDIF} end.", /директивы/],
  ["begin (*$IFDEF DEBUG*) writeln(1); (*$ENDIF*) end.", /директивы/],
  [`begin {${"x".repeat(limits.codeLength)}} end.`, /Код слишком длинный/],
  [
    `begin ${"begin ".repeat(limits.depth + 1)}${"end ".repeat(limits.depth + 1)}end.`,
    /вложенность/,
  ],
  [`begin ${"x:=1;".repeat(limits.blocks - 1)} end.`, /2000 блоков/],
])("ядро возвращает ошибку для входа %#", async (code, message) => {
  const result = await build(code);
  expect(result.sheets).toBeNull();
  expect(result.errors[0]?.message).toMatch(message);
});

describe("эталонные схемы Pascal", () => {
  test.each([
    [
      "sequence",
      "begin readln(n); n := n + 1; writeln(n) end.",
      "n = int(input())\nn = n + 1\nprint(n)",
    ],
    [
      "decision",
      "begin if n > 0 then writeln(n) else writeln(0) end.",
      "if n > 0:\n    print(n)\nelse:\n    print(0)",
    ],
    [
      "loop",
      "begin while i <= n do begin if i mod 2 = 0 then s := s + i; i := i + 1 end end.",
      "while i <= n:\n    if i % 2 == 0:\n        s = s + i\n    i = i + 1",
    ],
  ])("%s", async (name, pascal, python) => {
    const root = await parsePascal(pascal);
    const structure = convertPascal(root);
    if (!structure.ok) throw new Error(structure.errors.map(({ message }) => message).join("\n"));
    expect(gostCheck(layout(structure.program))).toEqual([]);

    const generated = flowchart(root, { language: "pascal" });
    const nativePython = await parsePython(python);
    const implicitPython = flowchart(nativePython);
    expect(flowchart(nativePython, { language: "python" })).toEqual(implicitPython);
    expect(generated).toEqual(implicitPython);
    expect(await build(pascal)).toEqual(generated);
    const sheet = generated.sheets?.[0];
    expect(sheet).toBeDefined();
    await expect(`${sheet?.svg}\n`).toMatchFileSnapshot(`../__snapshots__/pascal-${name}.svg`);
  });
});
