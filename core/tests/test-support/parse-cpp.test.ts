import { expect, test } from "vitest";
import { parseCpp } from "./parse-cpp.ts";

test("грамматика читает учебную программу с обоими видами for", async () => {
  const root = await parseCpp(`#include <iostream>
int main() {
  for (int i = 0; i < 3; ++i) std::cout << i;
  for (int x : values) std::cout << x;
}`);
  expect(root.hasError).toBe(false);
  const main = root.namedChildren.find(({ type }) => type === "function_definition");
  const body = main?.childForFieldName("body");
  expect(body?.namedChildren.map(({ type }) => type)).toEqual(["for_statement", "for_range_loop"]);
  expect(body?.namedChildren[1]?.startPosition.row).toBe(3);
});

test("грамматика даёт позиции синтаксической ошибки", async () => {
  const root = await parseCpp("int main() {\n  int x = 1\n}");
  expect(root.hasError).toBe(true);
  const pending = [root];
  const missing = [];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.isMissing) missing.push(node);
    pending.push(...node.children);
  }
  expect(missing.map(({ type, startPosition }) => [type, startPosition.row])).toEqual([[";", 1]]);
});

test("повторный разбор использует тот же парсер", async () => {
  const first = await parseCpp("int main() {}");
  const second = await parseCpp("int main() { return 0; }");
  expect(first.text).toBe("int main() {}");
  expect(second.namedChildren[0]?.type).toBe("function_definition");
});
