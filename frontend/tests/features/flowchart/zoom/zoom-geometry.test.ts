import { expect, test } from "vitest";
import {
  anchorDelta,
  bounded,
  buttonStep,
  constrain,
  drawingPercent,
  fitPercent,
  visiblePage,
} from "@/features/flowchart/zoom/zoom-geometry";
const view = { width: 500, height: 640 };
const portrait = { width: 400, height: 500 };
const wide = { width: 800, height: 400 };
test("масштаб рисунка учитывает исходное увеличение и пределы режима", () => {
  const tiny = { width: 50, height: 80 };
  expect(drawingPercent("initial", view, tiny, 100)).toBe(125);
  expect(drawingPercent("page", view, tiny, 100)).toBe(400);
  expect(drawingPercent("initial", view, wide, 100)).toBeNull();
  expect(drawingPercent("page", view, wide, 200)).toBe(125);
  expect(drawingPercent("page", view, wide, 20)).toBe(20);
  expect(drawingPercent("page", view, { width: 0, height: 0 }, 100)).toBeNull();
});
test("начальное вписывание учитывает поля, ориентацию и длинную бумагу", () => {
  const fit = (...pages: (typeof portrait)[]) => fitPercent("initial", view, pages, 0, 40, 20);
  expect(fit(portrait)).toBe(120);
  expect(fit({ width: 200, height: 200 })).toBe(125);
  expect(fit(portrait, wide)).toBe(62.5);
  expect(fit({ width: 500, height: 2000 })).toBe(100);
  expect(fit({ width: 5000, height: 500 })).toBe(20);
});
test("команды учитывают фиксированные строки управления и промежуток", () => {
  const pages = [portrait, wide];
  expect(fitPercent("page", view, pages, 0, 40, 20)).toBe(120);
  expect(fitPercent("width", view, pages, 0, 40, 20)).toBe(62.5);
  expect(fitPercent("all", view, pages, 0, 40, 20)).toBe(60);
  expect(fitPercent("page", view, [{ width: 50, height: 50 }], 0, 40, 20)).toBe(400);
});
test("пересечение учитывает обе оси и при равенстве выбирает верхний лист", () => {
  const top = { ...portrait, x: 0, y: -400 };
  const bottom = { ...wide, x: 100, y: 540 };
  expect(visiblePage([top, bottom], view)).toBe(0);
  expect(visiblePage([top, { ...bottom, x: 0 }], view)).toBe(1);
  expect(constrain([top, bottom], view)).toEqual({ x: 0, y: 0 });
});
test("зазор, разные ширины и исчезновение последнего листа", () => {
  const top = { ...portrait, x: -450, y: -560 };
  const bottom = { ...wide, x: -450, y: 660 };
  expect(visiblePage([top, bottom], view)).toBe(1);
  expect(constrain([top, bottom], view)).toEqual({ x: 0, y: 36 });
  expect(constrain([top], view)).toEqual({ x: -66, y: -76 });
});
test("шаг независим от списка, кнопки требуют полного шага", () => {
  expect(buttonStep(75, 1)).toBe(85);
  expect(buttonStep(75, -1)).toBe(65);
  expect(buttonStep(30, -1)).toBe(20);
  expect(buttonStep(390, 1)).toBe(400);
  for (const n of [20, 25]) expect(buttonStep(n, -1)).toBeNull();
  for (const n of [395, 400]) expect(buttonStep(n, 1)).toBeNull();
  expect(bounded(15)).toBe(20);
  expect(bounded(405)).toBe(400);
});
test("компенсация смещения оставляет точку под курсором", () => {
  expect(
    anchorDelta({ ...portrait, x: 50, y: 10 }, { ...wide, x: 0, y: 30 }, { x: 150, y: 110 }),
  ).toEqual({ x: 50, y: 0 });
});
