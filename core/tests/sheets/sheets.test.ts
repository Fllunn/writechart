import { describe, expect, test } from "vitest";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { checkSheets } from "../../src/gost/sheets-check.ts";
import { splitSheets, type Sheet } from "../../src/sheets/sheets.ts";
import { labExamples, scenarioExamples } from "../test-support/examples.ts";
import { assignments, partsOf } from "./sheets-support.ts";

const minScale = 2.5 / 3.5;

async function sheetsOf(code: string, comments = false) {
  const input = await partsOf(code, comments);
  const result = splitSheets(input);
  for (const sheet of result.sheets) expect(gostCheck(sheet.drawing)).toEqual([]);
  expect(checkSheets(result.sheets)).toEqual([]);
  return { input, ...result };
}

/** Длинная строка на оси делает все блоки оси широкими: ≈ 89 мм вместе с полями. */
const wideAxis = `print("${"широкая строка ".repeat(5)}")`;

/** Число колонок листа: верхние соединители входят в каждую колонку, кроме первой. */
const columnsOf = (sheet: Sheet) => {
  const xs = sheet.drawing.shapes.filter((s) => s.kind === "process").map((s) => Math.round(s.x));
  return new Set(xs).size;
};

describe("укладка в страницу отчёта", () => {
  test("схема помещается целиком: один лист 1:1 без соединителей", async () => {
    const { sheets, input } = await sheetsOf(scenarioExamples["starter-example"] ?? "");
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.scale).toBe(1);
    expect(sheets[0]?.drawing).toBe(input.whole);
  });

  test("схема чуть выше страницы: один лист в масштабе 257 / H", async () => {
    const { sheets, input } = await sheetsOf(assignments(17));
    expect(input.whole.height).toBeGreaterThan(257);
    expect(input.whole.height).toBeLessThan(360);
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.scale).toBeCloseTo(257 / input.whole.height);
    expect(sheets[0]?.drawing.connectors).toEqual([]);
  });

  test("высота ≈ 500 мм: один лист, две колонки, одна пара соединителей", async () => {
    const { sheets, input } = await sheetsOf(`${wideAxis}\n${assignments(28)}`);
    expect(input.whole.height).toBeGreaterThan(400);
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.drawing.connectors.map((c) => c.label)).toEqual(["А", "А"]);
    expect(sheets[0]?.scale).toBeGreaterThanOrEqual(minScale);
  });

  test("высота ≈ 1000 мм при ширине ≈ 90 мм: два листа с общим масштабом", async () => {
    const { sheets, input } = await sheetsOf(`${wideAxis}\n${assignments(58)}`);
    expect(input.whole.height).toBeGreaterThan(900);
    expect(sheets).toHaveLength(2);
    expect(sheets[0]?.scale).toBe(sheets[1]?.scale);
    expect((sheets[0]?.scale ?? 0) * 3.5).toBeGreaterThanOrEqual(2.5 - 1e-9);
  });

  test("широкая схема 260 × 207: один альбомный лист, шрифт ≈ 2,8 мм", async () => {
    const { sheets } = await sheetsOf(labExamples["lab-quadratic"] ?? "");
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.orientation).toBe("landscape");
    expect((sheets[0]?.scale ?? 0) * 3.5).toBeCloseTo(2.8, 1);
  });

  test("метки сквозные: по порядку листов и колонок, у каждой пары выход и вход", async () => {
    const { sheets } = await sheetsOf(`${wideAxis}\n${assignments(90)}`);
    const labels = sheets.flatMap((s) =>
      s.drawing.connectors.filter((c) => c.role === "out").map((c) => c.label),
    );
    expect(labels).toEqual(labels.map((_, i) => "АБВГДЕЖИКЛМНПРСТУФХЦШЩЭЮЯ"[i]));
    expect(sheets.length).toBeGreaterThan(1);
    expect(sheets.some((sheet) => columnsOf(sheet) > 1)).toBe(true);
  });

  test("повторная укладка даёт те же листы", async () => {
    const code = `${wideAxis}\n${assignments(58)}`;
    const first = splitSheets(await partsOf(code));
    const second = splitSheets(await partsOf(code));
    expect(second).toEqual(first);
  });
});

describe("подпрограммы на листах", () => {
  test("короткая подпрограмма — целиком в своей колонке, без соединителей", async () => {
    const code = `def inc(x):\n    y = x + 1\n    return y\n${wideAxis}\n${assignments(40)}\nz = inc(1)`;
    const { sheets, input } = await sheetsOf(code);
    expect(input.parts).toHaveLength(2);
    const sub = input.parts[1];
    const subStart = sub?.shapes.find((s) => s.role === "start")?.id;
    const sheet = sheets.find((s) => s.drawing.shapes.some((shape) => shape.id === subStart));
    const subIds = new Set(sub?.shapes.map((s) => s.id));
    // Все фигуры подпрограммы на одном листе.
    expect(sheet?.drawing.shapes.filter((s) => subIds.has(s.id))).toHaveLength(subIds.size);
  });
});

describe("кусок, который нельзя разрезать", () => {
  test("очень широкая схема: свой масштаб листа и предупреждение «слишком широкая»", async () => {
    const branch = (depth: number): string =>
      depth === 0
        ? `print("${"текст ".repeat(10)}")`
        : `if a${depth} > 0:\n${indent(`print("${"да ".repeat(12)}")`)}\nelse:\n${indent(branch(depth - 1))}`;
    const indent = (text: string) =>
      text
        .split("\n")
        .map((line) => `    ${line}`)
        .join("\n");
    const { sheets, warnings, input } = await sheetsOf(`${branch(3)}\n${assignments(80)}`);
    expect(input.whole.width).toBeGreaterThan(360);
    // Свой масштаб — только у листа с широким куском; остальные колонки на листах с общим масштабом.
    expect(sheets[0]?.own).toBe("wide");
    expect(warnings).toEqual([{ message: "Лист 1: шрифт меньше 2,5 мм — схема слишком широкая" }]);
    const common = sheets.filter((s) => !s.own);
    expect(common.length).toBeGreaterThan(0);
    expect(new Set(common.map((s) => s.scale)).size).toBe(1);
    for (const sheet of sheets)
      expect(sheet.drawing.width * sheet.scale).toBeLessThanOrEqual(257 + 1e-6);
  });

  test("блок с комментарием выше 360 мм: свой лист и предупреждение «слишком высокая»", async () => {
    const text = "слово ".repeat(700);
    const { sheets, warnings } = await sheetsOf(
      `${assignments(30)}\ny = 1  # ${text}\n${assignments(30)}`,
      true,
    );
    const tall = sheets.findIndex((s) => s.own === "tall");
    expect(tall).toBeGreaterThanOrEqual(0);
    expect(warnings.map((w) => w.message)).toContain(
      `Лист ${tall + 1}: шрифт меньше 2,5 мм — схема слишком высокая`,
    );
    const others = sheets.filter((s) => !s.own);
    expect(new Set(others.map((s) => s.scale)).size).toBe(1);
  });
});
