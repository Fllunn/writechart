/// <reference types="vite/client" />

import { expect, test } from "vitest";
import type { Drawing, Shape } from "../../src/drawing.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { convertPython } from "../../src/languages/python.ts";
import { layout } from "../../src/layout/layout.ts";
import { parsePython } from "../test-support/parse-python.ts";

type ReconcileLayout = (before: Drawing, after: Drawing, manual: ReadonlySet<string>) => Drawing;

const loadReconcileLayout = import.meta.glob<ReconcileLayout>(
  "../../src/layout/reconcile-layout.ts",
  { import: "reconcileLayout" },
)["../../src/layout/reconcile-layout.ts"];

async function reconcile(before: Drawing, after: Drawing, manual: readonly Shape[]) {
  if (!loadReconcileLayout) {
    throw new Error("Пункты 2.2–2.3: функция reconcileLayout ещё не реализована");
  }
  return (await loadReconcileLayout())(before, after, new Set(manual.map((shape) => shape.id)));
}

async function drawingOf(code: string, margin?: number): Promise<Drawing> {
  const parsed = convertPython(await parsePython(code));
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  return layout(parsed.program, margin === undefined ? undefined : { margin });
}

const textOf = (shape: Shape) =>
  shape.lines.map((line) => line.map((part) => part.text).join("")).join(" ");

function block(drawing: Drawing, text: string): Shape {
  const found = drawing.shapes.find((shape) => textOf(shape) === text);
  if (!found) throw new Error(`Нет блока «${text}»`);
  return found;
}

function decision(drawing: Drawing): Shape {
  const found = drawing.shapes.find((shape) => shape.kind === "decision");
  if (!found) throw new Error("Нет ромба");
  return found;
}

function center(shape: Shape) {
  return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
}

function expectSamePosition(actual: Shape, expected: Shape) {
  expect(center(actual).x).toBeCloseTo(center(expected).x, 6);
  expect(center(actual).y).toBeCloseTo(center(expected).y, 6);
}

function expectValid(drawing: Drawing) {
  const violations = gostCheck(drawing).filter(({ rule }) => rule !== "column-width");
  expect(violations).toEqual([]);
}

test("изменение текста сохраняет ручные позиции, когда структура и связи прежние", async () => {
  const before = await drawingOf("if x > 0:\n    a = 1\nb = 2", 140);
  const after = await drawingOf("if x >= 0:\n    a = 3\nb = 2");
  const oldDecision = decision(before);
  const oldAssignment = block(before, "a = 1");
  const result = await reconcile(before, after, [oldDecision, oldAssignment]);

  expect(textOf(decision(result))).toBe("x ≥ 0");
  expectSamePosition(decision(result), oldDecision);
  expectSamePosition(block(result, "a = 3"), oldAssignment);
  expectValid(result);
});

test.each([
  {
    title: "вставка команды сдвигает номера строк",
    oldCode: "a = 1\nb = 2",
    newCode: "c = 3\na = 1\nb = 2",
  },
  {
    title: "удаление команды сдвигает номера строк",
    oldCode: "c = 3\na = 1\nb = 2",
    newCode: "a = 1\nb = 2",
  },
])("$title и сохраняет ручные позиции оставшихся блоков", async ({ oldCode, newCode }) => {
  const before = await drawingOf(oldCode, 140);
  const after = await drawingOf(newCode);
  const a = block(before, "a = 1");
  const b = block(before, "b = 2");
  const result = await reconcile(before, after, [a, b]);

  expectSamePosition(block(result, "a = 1"), a);
  expectSamePosition(block(result, "b = 2"), b);
  expect(result.shapes.map(textOf).toSorted()).toEqual(after.shapes.map(textOf).toSorted());
  expectValid(result);
});

test("блок, перенесённый между ветками в коде, получает автоматически выбранную позицию", async () => {
  const before = await drawingOf("if flag:\n    a = 1\n    c = 3\nelse:\n    b = 2", 140);
  const after = await drawingOf("if flag:\n    c = 3\nelse:\n    b = 2\n    a = 1");
  const transferred = block(before, "a = 1");
  const stayed = block(before, "b = 2");
  const result = await reconcile(before, after, [transferred, stayed]);

  expect(center(block(result, "a = 1"))).not.toEqual(center(transferred));
  expectSamePosition(block(result, "b = 2"), stayed);
  expectValid(result);
});

test("при неоднозначном повторе ручная позиция не достаётся оставшемуся одинаковому блоку", async () => {
  const before = await drawingOf("a = 1\na = 1", 140);
  const after = await drawingOf("a = 1");
  const first = block(before, "a = 1");
  const result = await reconcile(before, after, [first]);

  expectSamePosition(block(result, "a = 1"), block(after, "a = 1"));
  expectValid(result);
});

test("выросший ромб сохраняет центр, когда новое размещение допустимо", async () => {
  const before = await drawingOf("if flag:\n    a = 1\nb = 2", 140);
  const after = await drawingOf(
    "if average_temperature > maximum_allowed_temperature:\n    a = 1\nb = 2",
  );
  const oldDecision = decision(before);
  const result = await reconcile(before, after, [oldDecision]);

  expect(decision(result).width).toBeGreaterThan(oldDecision.width);
  expectSamePosition(decision(result), oldDecision);
  expectValid(result);
});

test("конфликтующий выросший блок размещается автоматически, сосед сохраняет ручную позицию", async () => {
  const before = await drawingOf("if flag:\n    a = 1\nb = 2", 140);
  const condition =
    "a_long_sensor_reading > maximum_allowed_temperature or " +
    "a_long_secondary_sensor_reading > maximum_allowed_temperature or " +
    "a_long_tertiary_sensor_reading > maximum_allowed_temperature";
  const after = await drawingOf(`if ${condition}:\n    a = 1\nb = 2`);
  const oldDecision = decision(before);
  const neighbor = block(before, "a = 1");
  const result = await reconcile(before, after, [oldDecision, neighbor]);

  expect(center(oldDecision).y + decision(after).height / 2).toBeGreaterThan(neighbor.y);
  expect(decision(result).width).toBeGreaterThan(oldDecision.width);
  expect(center(decision(result))).not.toEqual(center(oldDecision));
  expectSamePosition(block(result, "a = 1"), neighbor);
  expectValid(result);
});
