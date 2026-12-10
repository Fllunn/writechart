import { expect, test } from "vitest";
import { parsePascal } from "./parse-pascal.ts";

test("грамматика читает учебную программу без заголовка", async () => {
  const root = await parsePascal(`var i, n: integer;
begin
  ReadLn(n);
  i := 1;
  while i <= n do begin
    if i mod 2 = 0 then writeln(i) else write('.');
    i := i + 1
  end
end.`);
  expect(root.hasError).toBe(false);
  const block = root.namedChildren[0]?.namedChildren.find(({ type }) => type === "block");
  expect(block?.startPosition.row).toBe(1);
  expect(block?.namedChildren.some(({ type }) => type === "while")).toBe(true);
});

test("грамматика даёт позиции синтаксической ошибки", async () => {
  const root = await parsePascal("begin\n  x := 1;\n  if x > 0 writeln(x)\nend.");
  expect(root.hasError).toBe(true);
  const block = root.namedChildren[0]?.namedChildren.find(({ type }) => type === "block");
  const invalidIf = block?.namedChildren.find(({ type }) => type === "if");
  expect(invalidIf?.hasError).toBe(true);
  expect(invalidIf?.startPosition.row).toBe(2);
});
