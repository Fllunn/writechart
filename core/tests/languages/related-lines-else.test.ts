import { describe, expect, test } from "vitest";
import { prepareFlowchart, type FlowchartOptions, type SyntaxNode } from "../../src/flowchart.ts";
import { parseCpp } from "../test-support/parse-cpp.ts";
import { parseCSharp } from "../test-support/parse-csharp.ts";
import { parsePascal } from "../test-support/parse-pascal.ts";
import { parsePython } from "../test-support/parse-python.ts";

/** Ромбы: начало и конец диапазона, связанные строки. */
function decisions(root: SyntaxNode, options: FlowchartOptions) {
  const { pages, errors } = prepareFlowchart(root, options);
  if (!pages) throw new Error(errors.map(({ message }) => message).join("\n"));
  return pages
    .flatMap(({ drawing }) => drawing.shapes)
    .filter(({ kind }) => kind === "decision")
    .map(({ sourceRange, relatedLines }) => [
      sourceRange?.startLine,
      sourceRange?.endLine,
      relatedLines,
    ])
    .toSorted((left, right) => Number(left[0]) - Number(right[0]));
}

describe("строка else — связанная строка ромба", () => {
  test("Python: else на своей строке", async () => {
    const root = await parsePython(`n = int(input())
s = 0
t = 1
if n % 2 == 0:
    s = 1
else:
    s = 2
print(s)`);
    expect(decisions(root, { language: "python" })).toEqual([[4, 4, [6]]]);
  });

  test("Python: elif — отдельный ромб, else относится к последнему elif", async () => {
    const root = await parsePython(`a = int(input())
if a > 0:
    print(1)
elif a < 0:
    print(2)
else:
    print(3)`);
    expect(decisions(root, { language: "python" })).toEqual([
      [2, 2, undefined],
      [4, 4, [6]],
    ]);
  });

  test("Python: без else связанных строк нет", async () => {
    const root = await parsePython(
      "a = int(input())\nif a > 0:\n    print(1)\nelif a < 0:\n    print(2)",
    );
    expect(decisions(root, { language: "python" })).toEqual([
      [2, 2, undefined],
      [4, 4, undefined],
    ]);
  });

  test("Pascal: else на своей строке", async () => {
    const root = await parsePascal(`program P;
var a, b: integer;
begin
  readln(a);
  if a > 1 then
    b := 1
  else
    b := 2;
  writeln(b)
end.`);
    expect(decisions(root, { language: "pascal" })).toEqual([[5, 5, [7]]]);
  });

  test("Pascal: else if — отдельный ромб без лишних строк", async () => {
    const root = await parsePascal(`program P;
var a, b: integer;
begin
  readln(a);
  if a > 1 then
    b := 1
  else if a < 0 then
    b := 2
  else
    b := 3;
  writeln(b)
end.`);
    expect(decisions(root, { language: "pascal" })).toEqual([
      [5, 5, undefined],
      [7, 7, [9]],
    ]);
  });

  test("C++: строка «} else {»", async () => {
    const root = await parseCpp(`#include <iostream>
int main() {
    int a;
    std::cin >> a;
    if (a > 1) {
        a = 1;
    } else {
        a = 2;
    }
    return 0;
}`);
    expect(decisions(root, { language: "cpp" })).toEqual([[5, 5, [7]]]);
  });

  test("C++: else if — отдельный ромб, «} else {» у последнего", async () => {
    const root = await parseCpp(`#include <iostream>
int main() {
    int a;
    std::cin >> a;
    if (a > 1) {
        a = 1;
    } else if (a < 0) {
        a = 2;
    } else {
        a = 3;
    }
    return 0;
}`);
    expect(decisions(root, { language: "cpp" })).toEqual([
      [5, 5, undefined],
      [7, 7, [9]],
    ]);
  });

  test("C#: строка «} else {» и else if", async () => {
    const root = await parseCSharp(`int a = int.Parse(Console.ReadLine());
if (a > 1) {
    a = 1;
} else if (a < 0) {
    a = 2;
} else {
    a = 3;
}
Console.WriteLine(a);`);
    expect(decisions(root, { language: "csharp" })).toEqual([
      [2, 2, undefined],
      [4, 4, [6]],
    ]);
  });

  test("C#: else на своей строке", async () => {
    const root = await parseCSharp(`int a = int.Parse(Console.ReadLine());
if (a > 1)
    a = 1;
else
    a = 2;
Console.WriteLine(a);`);
    expect(decisions(root, { language: "csharp" })).toEqual([[2, 2, [4]]]);
  });
});
