import { expect, test } from "vitest";
import { renderDrawio } from "../src/drawio/render-drawio.ts";
import {
  prepareFlowchart,
  renderFlowchart,
  type FlowchartOptions,
  type SyntaxNode,
} from "../src/flowchart.ts";
import { parseCpp } from "./test-support/parse-cpp.ts";
import { parseCSharp } from "./test-support/parse-csharp.ts";
import { parsePascal } from "./test-support/parse-pascal.ts";
import { parsePython } from "./test-support/parse-python.ts";

function pagesOf(root: SyntaxNode, options: FlowchartOptions = {}) {
  const { pages, errors } = prepareFlowchart(root, options);
  if (!pages) throw new Error(errors.map(({ message }) => message).join("\n"));
  return pages;
}

function rangedShapes(root: SyntaxNode, options: FlowchartOptions) {
  return pagesOf(root, options)
    .flatMap(({ drawing }) => drawing.shapes)
    .filter(({ role }) => !role)
    .map(({ kind, sourceRange }) => [kind, sourceRange?.startLine, sourceRange?.endLine] as const)
    .toSorted((left, right) => (left[1] ?? 0) - (right[1] ?? 0));
}

test("Python: диапазоны elif, многострочного вызова и заглушки в подпрограмме", async () => {
  const root = await parsePython(`def demo(x):
    if (
        x > 2
    ):
        print(
            x
        )
    elif x == 0: print(0)
    with lock:
        print(1)
`);
  expect(rangedShapes(root, { language: "python", comments: true })).toEqual([
    ["decision", 2, 4],
    ["data", 5, 7],
    ["decision", 8, 8],
    ["data", 8, 8],
    ["process", 9, 10],
  ]);
});

test("Pascal: until и метки case привязаны к своим строкам", async () => {
  const root = await parsePascal(`program Demo;
var x: integer;
procedure Show;
begin
  writeln(
    x)
end;
begin
  repeat
    x := x + 1
  until
    x > 2;
  case x of
    1,
    2: Show;
    3: writeln(3)
  end
end.`);
  expect(rangedShapes(root, { language: "pascal", comments: true })).toEqual([
    ["data", 5, 6],
    ["process", 10, 10],
    ["decision", 11, 12],
    ["decision", 14, 15],
    ["predefined", 15, 15],
    ["decision", 16, 16],
    ["data", 16, 16],
  ]);
});

test("C++: диапазон общего объявления, заголовок for и вывод внутри цикла", async () => {
  const root = await parseCpp(`int main() {
  int a = 1,
      b = 2;
  for (int i = 0;
       i < b;
       ++i
  )
    std::cout
      << a
      << i;
}`);
  expect(rangedShapes(root, { language: "cpp" })).toEqual([
    ["process", 2, 3],
    ["preparation", 4, 7],
    ["data", 8, 10],
  ]);
});

test("C#: отдельные диапазоны деклараторов, условия и вложенных вызовов", async () => {
  const root = await parseCSharp(`int a = 1,
    b = 2 +
        3;
while (
    a < b
) {
    if (a == 2) Console.WriteLine(
        a);
    a += 1;
}
`);
  expect(rangedShapes(root, { language: "csharp" })).toEqual([
    ["process", 1, 1],
    ["process", 2, 3],
    ["decision", 4, 6],
    ["decision", 7, 7],
    ["data", 7, 8],
    ["process", 9, 9],
  ]);
});

test("разбиение сохраняет диапазоны фигур, а экспорт не зависит от них", async () => {
  const statements = 180;
  const root = await parsePython(
    Array.from({ length: statements }, (_, index) => `x${index} = (\n    ${index} + 1\n)`).join(
      "\n",
    ),
  );
  const whole = pagesOf(root);
  const split = prepareFlowchart(root, { splitSheets: true });
  if (!split.pages) throw new Error("Схема не разбилась на листы");
  expect(split.pages.length).toBeGreaterThan(1);
  const shapeRanges = (pages: typeof whole) =>
    pages
      .flatMap(({ drawing }) => drawing.shapes)
      .filter(({ role }) => !role)
      .map(({ sourceRange }) => sourceRange)
      .toSorted((left, right) => (left?.startLine ?? 0) - (right?.startLine ?? 0));
  expect(shapeRanges(split.pages)).toEqual(shapeRanges(whole));
  expect(shapeRanges(split.pages)).toEqual(
    Array.from({ length: statements }, (_, index) => ({
      startLine: index * 3 + 1,
      endLine: index * 3 + 3,
    })),
  );
  expect(split.pages[1]?.drawing.shapes.some(({ sourceRange }) => sourceRange)).toBe(true);
  const connectors = split.pages.flatMap(({ drawing }) => drawing.connectors ?? []);
  expect(connectors.length).toBeGreaterThan(0);
  expect(connectors.some((connector) => "sourceRange" in connector)).toBe(false);
  expect(prepareFlowchart(root, { splitSheets: true })).toEqual(split);

  const withoutRanges = split.pages.map((page) => ({
    ...page,
    drawing: {
      ...page.drawing,
      shapes: page.drawing.shapes.map(({ sourceRange: _sourceRange, ...shape }) => shape),
    },
  }));
  expect(renderFlowchart({ ...split, pages: withoutRanges })).toEqual(renderFlowchart(split));
  expect(renderDrawio(withoutRanges)).toBe(renderDrawio(split.pages));
});
