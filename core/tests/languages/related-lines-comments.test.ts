import { describe, expect, test } from "vitest";
import { prepareFlowchart, type FlowchartOptions, type SyntaxNode } from "../../src/flowchart.ts";
import { parseCpp } from "../test-support/parse-cpp.ts";
import { parsePascal } from "../test-support/parse-pascal.ts";
import { parsePython } from "../test-support/parse-python.ts";

/** Блоки со связанными строками: вид, первая строка диапазона, связанные строки. */
function related(root: SyntaxNode, options: FlowchartOptions) {
  const { pages, errors } = prepareFlowchart(root, options);
  if (!pages) throw new Error(errors.map(({ message }) => message).join("\n"));
  return pages
    .flatMap(({ drawing }) => drawing.shapes)
    .filter(({ relatedLines }) => relatedLines)
    .map(({ kind, sourceRange, relatedLines }) => [kind, sourceRange?.startLine, relatedLines]);
}

const both = [false, true] as const;

describe("строки комментария — связанные строки блока", () => {
  test.each(both)("Python: комментарий над инструкцией (comments: %s)", async (comments) => {
    const root = await parsePython("# ввод\n# числа\nn = int(input())\nprint(n)");
    expect(related(root, { language: "python", comments })).toEqual([["data", 3, [1, 2]]]);
  });

  test.each(both)("Python: комментарий перед пустой строкой не связан (%s)", async (comments) => {
    const root = await parsePython("# заголовок\n\nn = int(input())\nprint(n)");
    expect(related(root, { language: "python", comments })).toEqual([]);
  });

  test.each(both)("Python: комментарий в конце тела не связан (%s)", async (comments) => {
    const root = await parsePython("n = int(input())\nwhile n > 0:\n    n = n - 1\n    # конец\n");
    expect(related(root, { language: "python", comments })).toEqual([]);
  });

  test("Python: каждая строка связана не более чем с одним блоком", async () => {
    const root = await parsePython(`# ввод
n = int(input())
# проверка
if n > 0:
    # положительное
    print(n)
else:
    # иначе
    print(-n)
# конец
print(0)`);
    const blocks = related(root, { language: "python" });
    expect(blocks).toEqual(
      expect.arrayContaining([
        ["data", 2, [1]],
        ["decision", 4, [3, 7]],
        ["data", 6, [5]],
        ["data", 9, [8]],
        ["data", 11, [10]],
      ]),
    );
    const lines = blocks.flatMap(([, , list]) => list ?? []);
    expect(lines.toSorted((a, b) => Number(a) - Number(b))).toEqual([1, 3, 5, 7, 8, 10]);
  });

  test.each(both)("Pascal: комментарий над инструкцией (comments: %s)", async (comments) => {
    const root = await parsePascal(`program P;
var n: integer;
begin
  { ввод }
  // числа
  readln(n);
  writeln(n)
end.`);
    expect(related(root, { language: "pascal", comments })).toEqual([["data", 6, [4, 5]]]);
  });

  test.each(both)("Pascal: комментарий перед пустой строкой не связан (%s)", async (comments) => {
    const root = await parsePascal(`program P;
var n: integer;
begin
  { заголовок }

  readln(n)
end.`);
    expect(related(root, { language: "pascal", comments })).toEqual([]);
  });

  test.each(both)("C++: комментарий над инструкцией (comments: %s)", async (comments) => {
    const root = await parseCpp(`#include <iostream>
int main() {
    int n;
    // ввод
    /* числа */
    std::cin >> n;
    return 0;
}`);
    expect(related(root, { language: "cpp", comments })).toEqual([["data", 6, [4, 5]]]);
  });

  test.each(both)("C++: комментарий в конце тела не связан (%s)", async (comments) => {
    const root = await parseCpp(`#include <iostream>
int main() {
    int n;
    std::cin >> n;
    // конец
}`);
    expect(related(root, { language: "cpp", comments })).toEqual([]);
  });
});
