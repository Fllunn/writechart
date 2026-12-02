/// <reference types="vite/client" />

import { expect, test } from "vitest";
import type { Drawing, FlowEndpoint, Point, Shape } from "../../src/drawing.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { convertPython } from "../../src/languages/python.ts";
import { layout, type LayoutOptions } from "../../src/layout/layout.ts";
import { parsePython } from "../test-support/parse-python.ts";

type MoveBlocks = (drawing: Drawing, ids: ReadonlySet<string>, delta: Point) => Drawing | null;

const loadMoveBlocks = import.meta.glob<MoveBlocks>("../../src/layout/move-blocks.ts", {
  import: "moveBlocks",
})["../../src/layout/move-blocks.ts"];

async function move(drawing: Drawing, shapes: readonly Shape[], delta: Point) {
  if (!loadMoveBlocks) throw new Error("Пункт 2.1: функция moveBlocks ещё не реализована");
  return (await loadMoveBlocks())(drawing, new Set(shapes.map((shape) => shape.id)), delta);
}

async function automatic(code: string, options?: Partial<LayoutOptions>): Promise<Drawing> {
  const parsed = convertPython(await parsePython(code));
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  return layout(parsed.program, options);
}

function block(drawing: Drawing, text: string): Shape {
  const found = drawing.shapes.find(
    (shape) => shape.lines.map((line) => line.map((part) => part.text).join("")).join(" ") === text,
  );
  if (!found) throw new Error(`Нет блока «${text}»`);
  return found;
}

function position(shape: Shape): Point {
  return { x: shape.x, y: shape.y };
}

function accepted(drawing: Drawing | null): Drawing {
  expect(drawing, "перенос должен быть допустимым").not.toBeNull();
  if (!drawing) throw new Error("Перенос отклонён");
  return drawing;
}

function endpointAt(drawing: Drawing, endpoint: FlowEndpoint | undefined): Point {
  if (!endpoint) throw new Error("Нет конца линии");
  if (endpoint.kind === "junction") {
    const junction = drawing.junctions.find((item) => item.id === endpoint.junctionId);
    if (!junction) throw new Error("Нет точки слияния");
    return junction.point;
  }
  const shape = drawing.shapes.find((item) => item.id === endpoint.shapeId);
  if (!shape) throw new Error("Нет фигуры у порта");
  const yRatio = { top: 0, bottom: 1, right: 0.5 }[endpoint.side];
  return {
    x: shape.x + shape.width * (endpoint.side === "right" ? 1 : 0.5),
    y: shape.y + shape.height * yRatio,
  };
}

function checkRoutes(before: Drawing, after: Drawing) {
  const links = (drawing: Drawing) =>
    drawing.lines.map(({ source, target, exit }) => ({ source, target, exit }));
  expect(after.lines).toHaveLength(before.lines.length);
  expect(links(after)).toEqual(expect.arrayContaining(links(before)));
  for (const { source, target, points, arrows } of after.lines) {
    const first = points[0];
    const last = points.at(-1);
    const from = endpointAt(after, source);
    const to = endpointAt(after, target);
    expect(first?.x).toBeCloseTo(from.x, 6);
    expect(first?.y).toBeCloseTo(from.y, 6);
    expect(last?.x).toBeCloseTo(to.x, 6);
    expect(last?.y).toBeCloseTo(to.y, 6);
    const expectedArrows: number[] = [];
    for (const [index, point] of points.entries()) {
      const previous = points[index - 1];
      if (!previous) continue;
      expect(point.x === previous.x || point.y === previous.y).toBe(true);
      if (point.x < previous.x || point.y < previous.y) expectedArrows.push(index);
    }
    expect(arrows).toEqual(expectedArrows);
  }
  expect(
    gostCheck(after)
      .map((violation) => violation.rule)
      .filter((rule) => rule !== "column-width"),
  ).toEqual([]);
}

test("сдвиг одного блока перестраивает линии между прежними портами", async () => {
  const baseline = await automatic("x = 1\ny = 2");
  const before = structuredClone(baseline);
  const x = block(baseline, "x = 1");
  const y = block(baseline, "y = 2");
  const moved = accepted(await move(baseline, [x], { x: 25, y: 0 }));

  expect(position(block(moved, "x = 1"))).toEqual({ x: x.x + 25, y: x.y });
  expect(position(block(moved, "y = 2"))).toEqual(position(y));
  expect(
    moved.lines.find((line) => line.from === x.id && line.to === y.id)?.points.length,
  ).toBeGreaterThan(2);
  checkRoutes(baseline, moved);
  expect(baseline).toEqual(before);
});

test("группа сдвигается на один вектор, а соседний блок остаётся на месте", async () => {
  const baseline = await automatic("x = 1\ny = 2\nz = 3");
  const [x, y, z] = ["x = 1", "y = 2", "z = 3"].map((text) => block(baseline, text));
  if (!x || !y || !z) throw new Error("Нет блоков примера");
  const moved = accepted(await move(baseline, [x, y], { x: 35, y: 3 }));

  expect(position(block(moved, "x = 1"))).toEqual({ x: x.x + 35, y: x.y + 3 });
  expect(position(block(moved, "y = 2"))).toEqual({ x: y.x + 35, y: y.y + 3 });
  expect(position(block(moved, "z = 3"))).toEqual(position(z));
  checkRoutes(baseline, moved);
});

test("линия между неподвижными блоками огибает сдвинутый на неё блок", async () => {
  const baseline = await automatic("x = 1\ny = 2\nz = 3", { gap: 30 });
  const x = block(baseline, "x = 1");
  const y = block(baseline, "y = 2");
  const z = block(baseline, "z = 3");
  const moved = accepted(await move(baseline, [z], { x: 0, y: x.y + x.height + 5 - z.y }));

  expect(position(block(moved, "x = 1"))).toEqual(position(x));
  expect(position(block(moved, "y = 2"))).toEqual(position(y));
  expect(
    moved.lines.find((line) => line.from === x.id && line.to === y.id)?.points.length,
  ).toBeGreaterThan(2);
  checkRoutes(baseline, moved);
});

test("после переноса ромба остаются слияние веток и подписи у соответствующих выходов", async () => {
  const baseline = await automatic("if x:\n    a = 1\nelse:\n    b = 2\nc = 3");
  const decision = block(baseline, "x");
  const moved = accepted(await move(baseline, [decision], { x: -27, y: 0 }));
  const nextDecision = block(moved, "x");
  const yes = moved.labels.find((label) => label.text === "да");
  const no = moved.labels.find((label) => label.text === "нет");
  const merge = moved.junctions[0];

  expect(moved.junctions.map((junction) => junction.id).toSorted()).toEqual(
    baseline.junctions.map((junction) => junction.id).toSorted(),
  );
  expect(merge).toBeDefined();
  expect(yes?.y).toBeGreaterThan(nextDecision.y + nextDecision.height);
  expect(no?.x).toBeGreaterThan(nextDecision.x + nextDecision.width);
  checkRoutes(baseline, moved);
});

test("возвраты во вложенных циклах ведут к своим точкам после сдвига тела", async () => {
  const baseline = await automatic("while i < n:\n    while j < n:\n        j += 1\n    i += 1");
  const body = block(baseline, "j = j + 1");
  const moved = accepted(await move(baseline, [body], { x: 65, y: 0 }));
  const targetOf = (drawing: Drawing, text: string) =>
    drawing.lines.find((line) => line.from === block(drawing, text).id)?.target;

  expect(targetOf(moved, "j = j + 1")).toEqual(targetOf(baseline, "j = j + 1"));
  expect(targetOf(moved, "i = i + 1")).toEqual(targetOf(baseline, "i = i + 1"));
  expect(targetOf(moved, "j = j + 1")).not.toEqual(targetOf(moved, "i = i + 1"));
  checkRoutes(baseline, moved);
});

test("наложение одного блока отклоняет весь сдвиг группы и оставляет предыдущий чертёж целым", async () => {
  const baseline = await automatic("x = 1\ny = 2\nz = 3");
  const labels = ["x = 1", "y = 2"];
  const last = accepted(
    await move(
      baseline,
      labels.map((text) => block(baseline, text)),
      { x: 8, y: 0 },
    ),
  );
  const snapshot = structuredClone(last);
  const fixed = block(last, "z = 3");
  const dragged = block(last, "y = 2");

  const rejected = await move(
    last,
    labels.map((text) => block(last, text)),
    {
      x: fixed.x - dragged.x,
      y: fixed.y - dragged.y,
    },
  );

  expect(rejected).toBeNull();
  expect(last).toEqual(snapshot);
});
