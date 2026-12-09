import { expect, test } from "vitest";
import type { Drawing } from "../../src/drawing.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { convertCpp } from "../../src/languages/cpp.ts";
import { layout } from "../../src/layout/layout.ts";
import { exit, nextShapes, shape } from "../test-support/flow-lines.ts";
import { parseCpp } from "../test-support/parse-cpp.ts";

async function drawingOf(code: string): Promise<Drawing> {
  const result = convertCpp(await parseCpp(code));
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return layout(result.program);
}

test("continue ведёт к обновлению и проверке for, break — к продолжению внешнего while", async () => {
  const drawing = await drawingOf(`int main() {
  while (n > 0) {
    for (int i = 0; i < n; ++i) {
      if (i == 1) continue;
      if (i == 2) break;
      cout << i;
    }
    --n;
  }
}`);
  const header = shape(drawing, "int i = 0; i < n; ++i");
  expect(nextShapes(drawing, exit(drawing, shape(drawing, "i == 1"), "да"))).toEqual([header.id]);
  expect(nextShapes(drawing, exit(drawing, shape(drawing, "i == 2"), "да"))).toEqual([
    shape(drawing, "--n").id,
  ]);
  expect(nextShapes(drawing, exit(drawing, shape(drawing, "i == 2"), "нет"))).toEqual([
    shape(drawing, "Вывод i").id,
  ]);
  expect(gostCheck(drawing)).toEqual([]);
});

test("continue в for по диапазону ведёт к следующему элементу", async () => {
  const drawing = await drawingOf(`int main() {
  for (int x : values) {
    if (x < 0) continue;
    cout << x;
  }
}`);
  expect(nextShapes(drawing, exit(drawing, shape(drawing, "x < 0"), "да"))).toEqual([
    shape(drawing, "int x : values").id,
  ]);
  expect(gostCheck(drawing)).toEqual([]);
});
