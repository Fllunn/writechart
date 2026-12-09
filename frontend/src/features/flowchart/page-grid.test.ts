import { expect, test } from "vitest";
import { gridGeometry, pageSize } from "./page-grid";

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
  expect(gridGeometry(page, image, 0)).toEqual({ step: 4.9, x: 0, y: 0 });
  const grid = gridGeometry(page, image, 125, { x: 10, y: 25 });
  expect(grid.step).toBeCloseTo(3.92);
  expect(grid.x).toBeCloseTo(63 % 3.92);
  expect(grid.y).toBeCloseTo(108.5 % 3.92);
});
