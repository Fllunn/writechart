import { describe, expect, test } from "vitest";
import { gostCheck } from "../../src/gost/gost-check.ts";
import { checkSheets } from "../../src/gost/sheets-check.ts";
import { splitSheets } from "../../src/sheets/sheets.ts";
import { randomProgram, seededRandom } from "../test-support/random-program.ts";
import { partsOf } from "./sheets-support.ts";

// Property-тест (design, решение 11): случайные программы 1–300 инструкций с фиксированным seed.
const random = seededRandom(20261205);
const cases = Array.from({ length: 200 }, (_, i) => ({
  seed: i + 1,
  statements: 1 + Math.floor(random() * 300),
  functions: random() < 0.5,
}));

describe("любая программа укладывается в листы по правилам", () => {
  test.each(cases)(
    "seed $seed, $statements инструкций",
    async ({ seed, statements, functions }) => {
      const code = randomProgram(seed, { statements, functions });
      const { sheets, warnings } = splitSheets(await partsOf(code));
      expect(warnings).toEqual([]);
      expect(checkSheets(sheets)).toEqual([]);
      for (const sheet of sheets) expect(gostCheck(sheet.drawing)).toEqual([]);
    },
  );

  test("генератор с тем же seed даёт ту же программу", () => {
    expect(randomProgram(42, { statements: 120, functions: true })).toBe(
      randomProgram(42, { statements: 120, functions: true }),
    );
  });
});
