import { expect, test } from "vitest";
import type { SyntaxNode } from "../../src/languages/syntax-node.ts";
import { parseCSharp } from "./parse-csharp.ts";

test.each([
  ["int n = 1; Console.WriteLine(n);", "global_statement"],
  ["class Program { static void Main() { Console.WriteLine(1); } }", "class_declaration"],
])("грамматика C# разбирает %s", async (code, entryType) => {
  const root = await parseCSharp(code);
  expect(root.type).toBe("compilation_unit");
  expect(root.hasError).toBe(false);
  expect(root.namedChildren[0]?.type).toBe(entryType);
});

test("дерево C# показывает строку пропущенной точки с запятой", async () => {
  const root = await parseCSharp("int a = 1;\nint b = 2\nint c = a + b;");
  expect(root.hasError).toBe(true);
  const pending: SyntaxNode[] = [root];
  const missingSemicolons: number[] = [];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.isMissing && node.type === ";") missingSemicolons.push(node.startPosition.row + 1);
    pending.push(...node.children);
  }
  expect(missingSemicolons).toEqual([2]);
});
