import { expect, test } from "vitest";
import { gridGeometry, pageSize } from "@/features/flowchart/canvas/page-grid";

test("единый лист растёт только по нужным осям", () => {
  expect(pageSize({ width: 100, height: 100 }, false)).toEqual({ width: 210, height: 297 });
  expect(pageSize({ width: 240, height: 180 }, false)).toEqual({ width: 240, height: 297 });
  expect(pageSize({ width: 180, height: 350 }, false)).toEqual({ width: 210, height: 350 });
  expect(pageSize({ width: 280, height: 400 }, false)).toEqual({ width: 280, height: 400 });
});

test("ориентация А4 для готовых листов отчёта", () => {
  expect(pageSize({ width: 165, height: 257 }, true)).toEqual({ width: 210, height: 297 });
  expect(pageSize({ width: 257, height: 165 }, true)).toEqual({ width: 297, height: 210 });
});

test("шаг и начало сетки учитывают размер и положение рисунка в отчёте", () => {
  const image = { width: 100, height: 120 };
  const page = pageSize(image, true);
  expect(gridGeometry(page, image, 100).step).toBe(4.9);
  expect(gridGeometry(page, image, 0)).toEqual({ step: 4.9, top: 24.5, height: 297, x: 0, y: 0 });
  const grid = gridGeometry(page, image, 125, { x: 10, y: 25 }, 5);
  expect(grid.step).toBeCloseTo(3.92);
  expect(grid.x).toBeCloseTo(63 % 3.92);
  expect(grid.top).toBeCloseTo(15.6);
  expect(grid.y).toBeCloseTo(35.6 % 3.92);
});

test("отступ до первого блока сохраняется при росте листа", () => {
  for (const height of [100, 290, 350]) {
    const image = { width: 180, height };
    const grid = gridGeometry(pageSize(image, false), image, 180, { x: 90, y: 17 }, 5.25);
    expect(grid.top + 5.25).toBeCloseTo(5 * grid.step);
    expect(grid.height).toBe(Math.max(297, height + 19.25));
    expect(grid.y).toBeCloseTo(36.25 % 4.9);
  }
});

test("верхний соединитель не обрезается, если внутреннее поле больше пяти клеток", () => {
  const image = { width: 165, height: 257 };
  const grid = gridGeometry(pageSize(image, true), image, 165, { x: 80, y: 45 }, 30);
  expect(grid.top).toBe(0);
  expect(grid.height).toBe(297);
  expect(grid.y).toBeCloseTo(45 % 4.9);
});
