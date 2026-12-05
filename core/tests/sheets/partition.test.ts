import { describe, expect, test } from "vitest";
import { connectorLabel, connectorLetters } from "../../src/sheets/labels.ts";
import { contentSpan, cutLevels } from "../../src/sheets/levels.ts";
import { partition, type PartCuts } from "../../src/sheets/partition.ts";
import { assignments, longWhile, partsOf, sizesOf } from "./sheets-support.ts";

async function cutsOf(code: string): Promise<PartCuts> {
  const input = await partsOf(code);
  const part = input.parts[0];
  if (!part) throw new Error("нет части");
  const span = contentSpan(part);
  return {
    top: span.top,
    bottom: span.bottom,
    levels: cutLevels(part, input.options.gap / 2, sizesOf(input)),
    shapeTops: part.shapes.map((s) => s.y).sort((a, b) => a - b),
  };
}

describe("разбиение части на колонки", () => {
  test("ровные колонки: высоты близки, а не «до края и остаток»", async () => {
    const cuts = await cutsOf(assignments(28)); // ≈ 470 мм
    const height = cuts.bottom - cuts.top;
    const result = partition(cuts, 349);
    expect(result.heights).toHaveLength(2);
    const [first = 0, second = 0] = result.heights;
    // Разница не больше одного шага последовательности с соединителем.
    expect(Math.abs(first - second)).toBeLessThan(25);
    expect(first).toBeLessThan(height * 0.6);
  });

  test("разрез между шагами: одна пара соединителей на оси", async () => {
    const cuts = await cutsOf(assignments(28));
    const result = partition(cuts, 349);
    expect(result.cuts).toHaveLength(1);
    const level = cuts.levels[result.cuts[0] ?? -1];
    expect(level?.crossings).toHaveLength(1);
    expect(level?.extra).toBe(0);
  });

  test("цикл целиком: если цикл помещается в колонку, разрез не проходит через него", async () => {
    const code = [assignments(12), "while i < n:", assignments(6, "    "), assignments(12)].join(
      "\n",
    );
    const cuts = await cutsOf(code);
    const result = partition(cuts, 300);
    for (const index of result.cuts) expect(cuts.levels[index]?.extra).toBe(0);
  });

  test("тело цикла выше колонки: разрез через все линии, колонки не выше нормы", async () => {
    const cuts = await cutsOf(longWhile(30));
    const limit = 349;
    const result = partition(cuts, limit);
    expect(result.cuts.some((index) => (cuts.levels[index]?.crossings.length ?? 0) === 3)).toBe(
      true,
    );
    expect(result.overflow.every((tall) => !tall)).toBe(true);
    for (const height of result.heights) expect(height).toBeLessThanOrEqual(limit + 1e-6);
  });

  test("кусок выше колонки без мест разреза — колонка с флагом", async () => {
    const cuts = await cutsOf(assignments(6));
    const result = partition(cuts, 20);
    expect(result.overflow.some(Boolean)).toBe(true);
  });

  test("в каждой колонке не меньше двух фигур", async () => {
    const cuts = await cutsOf(assignments(40));
    const result = partition(cuts, 120);
    const ys = [cuts.top, ...result.cuts.map((i) => cuts.levels[i]?.y ?? 0), cuts.bottom];
    for (let i = 0; i + 1 < ys.length; i++) {
      const count = cuts.shapeTops.filter((top) => top > (ys[i] ?? 0) && top < (ys[i + 1] ?? 0));
      expect(count.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("метки соединителей", () => {
  test("А … Я, затем А1, А2", () => {
    expect(connectorLabel(0)).toBe("А");
    expect(connectorLabel(24)).toBe("Я");
    expect(connectorLabel(25)).toBe("А1");
    expect(connectorLabel(50)).toBe("А2");
  });

  test("без букв Ё З Й О Ч Ъ Ы Ь", () => {
    expect(connectorLetters).toHaveLength(25);
    for (const letter of "ЁЗЙОЧЪЫЬ") expect(connectorLetters).not.toContain(letter);
  });
});
