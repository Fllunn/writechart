import { expect, test } from "vitest";
import { convertPascal } from "../../src/languages/pascal.ts";
import { limits } from "../../src/limits.ts";
import { parsePascal } from "../test-support/parse-pascal.ts";
import { plainText } from "../test-support/plain-text.ts";

async function programOf(code: string) {
  const result = convertPascal(await parsePascal(code));
  if (!result.ok) throw new Error(result.errors.map(({ message }) => message).join("\n"));
  expect(result.warnings).toEqual([]);
  return result.program;
}

test("тела подпрограмм показаны в порядке объявлений", async () => {
  const program = await programOf(`procedure Update(var n: Integer);
  var temp: Integer;
  function NextValue: Integer;
  begin NextValue := n + 1 end;
  begin temp := n; n := temp + 1 end;
  begin WriteLn(1) end.`);
  expect(program.body.map(({ kind }) => kind)).toEqual(["output"]);
  expect(program.subprograms?.map(({ signature }) => signature)).toEqual([
    "procedure Update(var n: Integer)",
    "function NextValue: Integer",
  ]);
  expect(program.subprograms?.map(({ body }) => body.map(({ kind }) => kind))).toEqual([
    ["process", "process"],
    ["process"],
  ]);
});

test("вызовы Pascal используют видимую подпрограмму и не изменяют поток возврата", async () => {
  const program = await programOf(`procedure Reset;
    begin WriteLn(0) end;
  function GetValue: Integer;
    begin GetValue := 1 end;
  function Fact(n: Integer): Integer;
    var GetValue: Integer;
    begin
      GetValue := 1;
      if n > 1 then Fact := n * fAcT(n - 1);
      Fact := Fact + GetValue;
      WriteLn(GetValue)
    end;
  begin RESET; n := 1 + GetValue; s := Fact(n) end.`);
  expect(program.body.map(({ kind }) => kind)).toEqual(["predefined", "predefined", "predefined"]);
  const body = program.subprograms?.[2]?.body;
  expect(body).toMatchObject([
    { kind: "process" },
    { kind: "if", then: [{ kind: "predefined" }] },
    { kind: "process" },
    { kind: "output" },
  ]);
});

test("case вызывает функцию селектора один раз перед проверками", async () => {
  const program = await programOf(`function GetCode: Integer;
    begin GetCode := 1 end;
    begin
      case GetCode() of
        0, 2: WriteLn(1);
        3..5: WriteLn(2);
        else WriteLn(3)
      end
    end.`);
  expect(program.body).toMatchObject([{ kind: "predefined" }, { kind: "case" }]);
  const [selector, selection] = program.body;
  expect(selector?.kind === "predefined" && plainText(selector.text)).toContain("GetCode()");
  expect(
    selection?.kind === "case" && selection.arms.map(({ condition }) => plainText(condition)),
  ).toEqual(["Значение выбора = 0 ИЛИ Значение выбора = 2", "3 ≤ Значение выбора ≤ 5"]);
});

test("метки case учитываются как отдельные блоки без увеличения глубины", async () => {
  const code = (arms: number) =>
    `begin case v of ${Array.from({ length: arms }, (_, i) => `${i}: x := 1;`).join(" ")} end end.`;
  const max = (limits.blocks - 2) / 2;
  const program = await programOf(code(max));
  expect(program.body).toMatchObject([{ kind: "case", arms: expect.any(Array) }]);
  expect(convertPascal(await parsePascal(code(max + 1)))).toMatchObject({
    ok: false,
    errors: [{ message: expect.stringContaining("2000 блоков") }],
  });
});

test("глубина операторов учитывает окружающие подпрограммы", async () => {
  const names = Array.from({ length: limits.depth }, (_, i) => `procedure P${i};\n`);
  const code = (body: string) =>
    names.join("") +
    `begin ${body} end;\n` +
    "begin end;\n".repeat(names.length - 1) +
    "begin end.";
  expect(convertPascal(await parsePascal(code("x := 1"))).ok).toBe(true);
  expect(convertPascal(await parsePascal(code("while x > 0 do x := 1")))).toMatchObject({
    ok: false,
    errors: [{ message: expect.stringContaining("больше 50 уровней") }],
  });
});
