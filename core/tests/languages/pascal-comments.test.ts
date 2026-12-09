import { expect, test } from "vitest";
import { prepareFlowchart } from "../../src/flowchart.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { parsePascal } from "../test-support/parse-pascal.ts";

test("Pascal показывает комментарии у подпрограммы, присваивания и условия repeat", async () => {
  const root = await parsePascal(`(* Первая строка
вторая строка *)
procedure P;
begin
  {Начальное значение}
  (*до цикла*)
  x := 1; // проверить
  repeat // заголовок
    x := x - 1
  until x = 0; {условие}
end;
begin P end.`);
  const enabled = prepareFlowchart(root, { language: "pascal", comments: true });
  const disabled = prepareFlowchart(root, { language: "pascal", comments: false });
  const drawing = enabled.pages?.[0]?.drawing;
  if (!drawing) throw new Error("нет схемы с комментариями");
  const annotations = drawing.comments.map(({ target, lines }) => ({
    line: drawing.shapes.find(({ id }) => id === target)?.sourceLine,
    text: lines
      .flat()
      .map(({ text }) => text)
      .join(" "),
  }));
  expect(annotations).toEqual(
    expect.arrayContaining([
      { line: undefined, text: "Первая строка вторая строка" },
      { line: 7, text: "Начальное значение до цикла проверить" },
      { line: 8, text: "заголовок условие" },
    ]),
  );
  expect(disabled.pages?.[0]?.drawing.comments).toEqual([]);
  expect(gostCheck(drawing)).toEqual([]);
});

test("комментарий на строке с несколькими операторами попадает к ближайшему", async () => {
  const root = await parsePascal("begin\nx := 1; y := 2; {Только у y}\nend.");
  const drawing = prepareFlowchart(root, { language: "pascal", comments: true }).pages?.[0]
    ?.drawing;
  const [comment] = drawing?.comments ?? [];
  expect(drawing?.comments).toHaveLength(1);
  const target = drawing?.shapes.find(({ id }) => id === comment?.target);
  expect(
    target?.lines
      .flat()
      .map(({ text }) => text)
      .join(""),
  ).toBe("y = 2");
});

test("комментарий к внешнему repeat остаётся у его ромба при двух циклах на строке", async () => {
  const root = await parsePascal("begin repeat repeat x := 1 until b; until a; // outer\nend.");
  const drawing = prepareFlowchart(root, { language: "pascal", comments: true }).pages?.[0]
    ?.drawing;
  expect(drawing?.comments).toHaveLength(1);
  const target = drawing?.shapes.find(({ id }) => id === drawing.comments[0]?.target);
  expect(
    target?.lines
      .flat()
      .map(({ text }) => text)
      .join(""),
  ).toBe("a");
});

test("комментарий после end относится к выбору case", async () => {
  const root = await parsePascal(`begin
  case x of
    1: x := 2
  end; // Проверка выбора
end.`);
  const drawing = prepareFlowchart(root, { language: "pascal", comments: true }).pages?.[0]
    ?.drawing;
  expect(drawing?.comments).toHaveLength(1);
  const target = drawing?.shapes.find(({ id }) => id === drawing.comments[0]?.target);
  expect(target?.kind).toBe("decision");
});

test("комментарий внутри заголовка подпрограммы отображается выноской по настройке", async () => {
  const root = await parsePascal("procedure P({описание} x: Integer); begin end; begin P(1) end.");
  const disabled = prepareFlowchart(root, { language: "pascal", comments: false }).pages?.[0]
    ?.drawing;
  const enabled = prepareFlowchart(root, { language: "pascal", comments: true }).pages?.[0]
    ?.drawing;
  const labels = disabled?.shapes
    .flatMap((shape) => shape.lines.flat())
    .map(({ text }) => text)
    .join(" ");
  expect(labels).toContain("Integer");
  expect(labels).not.toContain("описание");
  expect(disabled?.comments).toEqual([]);
  expect(enabled?.comments.flatMap(({ lines }) => lines.flat().map(({ text }) => text))).toEqual([
    "описание",
  ]);
});
