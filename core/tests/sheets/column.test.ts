import { describe, expect, test } from "vitest";
import type { ArrowRule, Drawing } from "../../src/drawing.ts";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { buildColumn } from "../../src/sheets/column.ts";
import {
  contentSpan,
  cutLevels,
  type ConnectorSizes,
  type CutLevel,
} from "../../src/sheets/levels.ts";
import { assignments, longWhile, partsOf, sizesOf } from "./sheets-support.ts";

async function setup(code: string) {
  const input = await partsOf(code);
  const part = input.parts[0];
  if (!part) throw new Error("нет части");
  const sizes = sizesOf(input);
  return { input, part, sizes, levels: cutLevels(part, input.options.gap / 2, sizes) };
}

/** Колонки выше и ниже уровня как отдельные чертежи — для gostCheck. */
function halves(part: Drawing, level: CutLevel, sizes: ConnectorSizes, rule: ArrowRule) {
  const span = contentSpan(part);
  const upper = buildColumn(
    part,
    { y: span.top },
    { y: level.y, level, labels: level.crossings.map((_, i) => `А${i}`) },
    sizes,
    rule,
  );
  const lower = buildColumn(
    part,
    { y: level.y, level, labels: level.crossings.map((_, i) => `А${i}`) },
    { y: span.bottom },
    sizes,
    rule,
  );
  const asDrawing = (column: typeof upper): Drawing => ({ ...part, ...column });
  return { upper, lower, drawings: [asDrawing(upper), asDrawing(lower)] };
}

describe("колонка", () => {
  test("высота — полоса плюс место под соединитель, фигуры целиком", async () => {
    const { input, part, sizes, levels } = await setup(assignments(10));
    const level = levels[4];
    if (!level) throw new Error("нет уровня");
    const { upper, lower } = halves(part, level, sizes, input.options.arrowRule);
    const span = contentSpan(part);
    expect(upper.bottom - upper.top).toBeCloseTo(
      level.y - span.top + level.connectorSpace + level.outPad,
    );
    expect(lower.bottom - lower.top).toBeCloseTo(
      span.bottom - level.y + level.connectorSpace + level.inPad,
    );
    expect(upper.shapes.length + lower.shapes.length).toBe(part.shapes.length);
    expect(level.connectorSpace).toBeCloseTo(sizes.diameter);
  });

  test("соединитель стоит от блока на межблочный промежуток", async () => {
    const { input, part, sizes, levels } = await setup(assignments(10));
    const level = levels[4];
    if (!level) throw new Error("нет уровня");
    const { upper, lower } = halves(part, level, sizes, input.options.arrowRule);
    const lowest = Math.max(...upper.shapes.map((s) => s.y + s.height));
    const out = upper.connectors[0];
    expect((out?.y ?? 0) - sizes.diameter / 2 - lowest).toBeCloseTo(input.options.gap);
    const highest = Math.min(...lower.shapes.map((s) => s.y));
    const entry = lower.connectors[0];
    expect(highest - ((entry?.y ?? 0) + sizes.diameter / 2)).toBeCloseTo(input.options.gap);
    expect(out?.role).toBe("out");
    expect(entry?.role).toBe("in");
  });
});

describe("соединители на разрезе", () => {
  test("тело while: возврат вверх входит в окружность со стрелкой, линии вниз без стрелок", async () => {
    const { input, part, sizes, levels } = await setup(longWhile(12));
    const level = levels.find((l) => l.crossings.length === 3);
    if (!level) throw new Error("нет уровня в теле");
    const { lower, drawings } = halves(part, level, sizes, input.options.arrowRule);
    // Нижняя колонка: возврат идёт вверх и кончается на низу своей окружности.
    const back = lower.connectors.find((c) => c.role === "out");
    expect(back).toBeDefined();
    const intoBack = lower.lines.find((line) => {
      const end = line.points.at(-1);
      return (
        end &&
        Math.abs(end.x - (back?.x ?? 0)) < 0.001 &&
        Math.abs(end.y - ((back?.y ?? 0) + sizes.diameter / 2)) < 0.001
      );
    });
    expect(intoBack?.arrows).toContain((intoBack?.points.length ?? 0) - 1);
    // Линии вниз из входных окружностей — без стрелок на первом отрезке.
    for (const entry of lower.connectors.filter((c) => c.role === "in")) {
      const from = lower.lines.find((line) => {
        const start = line.points[0];
        return start && Math.abs(start.x - entry.x) < 0.001;
      });
      expect(from?.arrows.includes(1)).toBe(false);
    }
    for (const drawing of drawings) expect(gostCheck(drawing)).toEqual([]);
  });

  test("вложенные циклы: соединители лесенкой не накрывают друг друга, линии не проходят через них", async () => {
    const code = [
      "while a < b:",
      "    while c < d:",
      "        for i in range(n):",
      assignments(20, "            "),
    ].join("\n");
    const { input, part, sizes, levels } = await setup(code);
    const level = levels.find((l) => l.crossings.some((c) => c.stair > 0));
    if (!level) throw new Error("нет уровня с лесенкой");
    const { drawings } = halves(part, level, sizes, input.options.arrowRule);
    for (const drawing of drawings) {
      const rules = gostCheck(drawing).map((v) => v.rule);
      expect(rules).not.toContain("shapes-overlap");
      expect(rules).not.toContain("line-through-connector");
      expect(gostCheck(drawing)).toEqual([]);
    }
  });
});
