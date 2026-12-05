import { describe, expect, test } from "vitest";
import { cutLevels } from "../../src/sheets/levels.ts";
import { assignments, longWhile, partsOf, sizesOf } from "./sheets-support.ts";

async function levelsOf(code: string, comments = false) {
  const input = await partsOf(code, comments);
  const part = input.parts[0];
  if (!part) throw new Error("нет части");
  return { part, levels: cutLevels(part, input.options.gap / 2, sizesOf(input)) };
}

describe("места разреза", () => {
  test("последовательность присваиваний: уровни между блоками, на каждом одна линия на оси", async () => {
    const { part, levels } = await levelsOf(assignments(8));
    expect(levels.length).toBeGreaterThan(0);
    for (const level of levels) {
      expect(level.crossings).toHaveLength(1);
      expect(level.extra).toBe(0);
      for (const shape of part.shapes)
        expect(level.y < shape.y || level.y > shape.y + shape.height).toBe(true);
    }
  });

  test("в теле while уровень пересекают ось, возврат и выход «нет»", async () => {
    const { part, levels } = await levelsOf(longWhile(6));
    const decision = part.shapes.find((s) => s.kind === "decision");
    const exit = part.lines.find((l) => l.exit === "нет");
    const bottom = Math.max(...(exit?.points.map((p) => p.y) ?? [0]));
    const inBody = levels.filter((l) => l.y > (decision?.y ?? 0) && l.y < bottom);
    expect(inBody.length).toBeGreaterThan(0);
    for (const level of inBody.filter((l) => l.crossings.length === 3)) {
      expect(level.extra).toBe(2);
    }
    expect(inBody.some((l) => l.crossings.length === 3)).toBe(true);
  });

  test("ступени лесенки: близкие линии идут ступенями, далёкие — на одной высоте", async () => {
    const code = [
      "while a < b:",
      "    while c < d:",
      "        for i in range(n):",
      assignments(20, "            "),
    ].join("\n");
    const { levels } = await levelsOf(code);
    const crowded = levels.find((l) => l.crossings.length >= 4);
    expect(crowded).toBeDefined();
    const crossings = crowded?.crossings ?? [];
    crossings.forEach((c, i) => {
      const previous = crossings[i - 1];
      if (!previous) return expect(c.stair).toBe(0);
      expect(c.stair).toBe(c.x - previous.x < 7 + 5.25 ? previous.stair + 1 : 0);
    });
    expect(crossings.some((c) => c.stair > 0)).toBe(true);
  });
});

describe("где резать нельзя", () => {
  test("ветка «да»: нет уровня между ромбом и первым блоком ветки", async () => {
    const code = `x = 1\ny = 2\nif x > 0:\n${assignments(3, "    ")}\nz = 3\nw = 4`;
    const { part, levels } = await levelsOf(code);
    const yes = part.lines.find((l) => l.exit === "да");
    const ys = yes?.points.map((p) => p.y) ?? [];
    for (const level of levels)
      expect(level.y < Math.min(...ys) || level.y > Math.max(...ys)).toBe(true);
  });

  test("последний блок: ниже каждого уровня не меньше двух фигур", async () => {
    const { part, levels } = await levelsOf(assignments(5));
    const end = part.shapes.find((s) => s.role === "end");
    const last = levels.at(-1);
    expect(last).toBeDefined();
    expect(part.shapes.filter((s) => s.y > (last?.y ?? 0))).toHaveLength(2);
    expect(levels.every((l) => l.y < (end?.y ?? 0))).toBe(true);
  });

  test("высокий комментарий: уровни не проходят через комментарий", async () => {
    const tall = Array.from({ length: 6 }, (_, i) => `# строка ${i}`).join("\n");
    const { part, levels } = await levelsOf(`x = 1\ny = 2\n${tall}\nz = 3\nw = 4\nv = 5`, true);
    const comment = part.comments[0];
    expect(comment).toBeDefined();
    for (const level of levels) {
      const outside =
        level.y < (comment?.y ?? 0) || level.y > (comment?.y ?? 0) + (comment?.height ?? 0);
      expect(outside).toBe(true);
    }
  });
});
