import { expect, test } from "vitest";
import type { Drawing, FlowLine, Shape } from "../../src/drawing.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { checkSheets } from "../../src/gost/sheets-check.ts";
import { convertPascal } from "../../src/languages/pascal.ts";
import { layout, layoutParts } from "../../src/layout/layout.ts";
import { splitSheets } from "../../src/sheets/sheets.ts";
import { parsePascal } from "../test-support/parse-pascal.ts";

async function programOf(code: string) {
  const result = convertPascal(await parsePascal(code));
  if (!result.ok) throw new Error(result.errors.map(({ message }) => message).join("\n"));
  expect(result.warnings).toEqual([]);
  return result.program;
}

const drawingOf = async (code: string) => layout(await programOf(code));

function shapeAt(drawing: Drawing, sourceLine: number, kind?: Shape["kind"]): Shape {
  const shape = drawing.shapes.find(
    (shape) => shape.sourceLine === sourceLine && (kind === undefined || shape.kind === kind),
  );
  if (!shape) throw new Error(`Нет фигуры для строки ${sourceLine}`);
  return shape;
}

function exitOf(drawing: Drawing, shape: Shape, exit: FlowLine["exit"]): FlowLine {
  const line = drawing.lines.find((line) => line.from === shape.id && line.exit === exit);
  if (!line) throw new Error(`Нет выхода от фигуры ${shape.id}`);
  return line;
}

test.each([
  ["1 TO 3", "i от 1 до 3"],
  ["3 DownTo 1", "i от 3 вниз до 1"],
  ["3 to 1", "i от 3 до 1"],
  ["1 to Abs(n)", "i от 1 до Abs(n)"],
])("цикл for %s показывает направление и имеет выход перед телом", async (range, heading) => {
  const drawing = await drawingOf(`begin
  for i := ${range} do
    WriteLn(i);
  WriteLn(0)
end.`);
  const loop = shapeAt(drawing, 2, "preparation");
  const body = shapeAt(drawing, 3, "data");
  const after = shapeAt(drawing, 4, "data");
  expect(
    loop.lines
      .flat()
      .map(({ text }) => text)
      .join(""),
  ).toBe(heading);
  expect(loop.y).toBeLessThan(body.y);
  expect(exitOf(drawing, loop, "да").to).toBe(body.id);
  expect(exitOf(drawing, body, undefined).to).toBe(loop.id);
  const skipped = exitOf(drawing, loop, "нет");
  expect(drawing.lines.find((line) => line.to === after.id)?.points[0]).toEqual(
    skipped.points.at(-1),
  );
  expect(gostCheck(drawing)).toEqual([]);
});

test("repeat входит в тело, проверяет условие внизу и выходит по «да»", async () => {
  const drawing = await drawingOf(`begin
  repeat
    ReadLn(n);
    s := s + n
  until n = 0;
  WriteLn(s)
end.`);
  const read = shapeAt(drawing, 3, "data");
  const add = shapeAt(drawing, 4, "process");
  const decision = shapeAt(drawing, 2, "decision");
  const after = shapeAt(drawing, 6, "data");
  const incoming = drawing.lines.find((line) => line.from === undefined && line.to === read.id);
  expect(read.y).toBeLessThan(decision.y);
  expect(exitOf(drawing, read, undefined).to).toBe(add.id);
  expect(exitOf(drawing, add, undefined).to).toBe(decision.id);
  expect(exitOf(drawing, decision, "да").to).toBe(after.id);
  expect(incoming?.points[0]).toEqual(exitOf(drawing, decision, "нет").points.at(-1));
  expect(gostCheck(drawing)).toEqual([]);
});

test("пустой repeat по «нет» возвращается к проверке", async () => {
  const drawing = await drawingOf("begin\nrepeat until done;\nWriteLn(1)\nend.");
  const decision = shapeAt(drawing, 2, "decision");
  const no = exitOf(drawing, decision, "нет");
  const incoming = drawing.lines.find((line) => line.from === undefined && line.to === decision.id);
  expect(incoming?.points[0]).toEqual(no.points.at(-1));
  expect(exitOf(drawing, decision, "да").to).toBe(shapeAt(drawing, 3).id);
  expect(gostCheck(drawing)).toEqual([]);
});

test("длинный repeat с вложенной проверкой укладывается на листы", async () => {
  const program = await programOf(`begin
  x := 0;
  repeat
    ${"x := x + 1;\n".repeat(34)}
    if x > 34 then WriteLn(x)
  until x >= 40;
  ${"x := x + 1;\n".repeat(24)}
  WriteLn(x)
end.`);
  const drawings = layoutParts(program);
  const { sheets } = splitSheets(drawings);
  expect(gostCheck(drawings.whole)).toEqual([]);
  expect(sheets.length).toBeGreaterThan(1);
  expect(checkSheets(sheets)).toEqual([]);
  expect(sheets.flatMap(({ drawing }) => gostCheck(drawing))).toEqual([]);
});

test("case сохраняет список, диапазон и ветку else", async () => {
  const drawing = await drawingOf(`begin
    case n + 1 of
      0, 2: WriteLn(1);
      3..5: WriteLn(2);
      else WriteLn(3)
    end;
    WriteLn(4)
  end.`);
  const captions = drawing.shapes.map((shape) =>
    shape.lines
      .flat()
      .map(({ text }) => text)
      .join(" "),
  );
  expect(captions.filter((text) => text.includes("n + 1"))).toHaveLength(1);
  expect(captions.join(" ")).toMatch(/= 0.*ИЛИ.*= 2/);
  expect(captions.join(" ")).toMatch(/3 ≤.*≤ 5/);
  expect(exitOf(drawing, shapeAt(drawing, 3, "decision"), "да").to).toBe(
    shapeAt(drawing, 3, "data").id,
  );
  expect(exitOf(drawing, shapeAt(drawing, 4, "decision"), "нет").to).toBe(shapeAt(drawing, 5).id);
  expect(gostCheck(drawing)).toEqual([]);
});

test("case без else оставляет выход при несовпадении", async () => {
  const drawing = await drawingOf(`begin
    case ch of
      'a'..'c': WriteLn(ch)
    end;
    WriteLn(0)
  end.`);
  const no = exitOf(drawing, shapeAt(drawing, 3, "decision"), "нет");
  expect(no.points.at(-1)).toEqual(
    drawing.lines.find((line) => line.to === shapeAt(drawing, 5).id)?.points[0],
  );
  expect(gostCheck(drawing)).toEqual([]);
});

test("case сохраняет символьные коды и диапазоны из них", async () => {
  const drawing = await drawingOf(`begin
    case ch of
      #65..#$43: WriteLn(1);
      #68: WriteLn(2)
    end
  end.`);
  const labels = drawing.shapes
    .filter((shape) => shape.kind === "decision")
    .map((shape) =>
      shape.lines
        .flat()
        .map(({ text }) => text)
        .join(""),
    );
  expect(labels).toEqual(["#65 ≤ ch ≤ #$43", "ch = #68"]);
  expect(gostCheck(drawing)).toEqual([]);
});
