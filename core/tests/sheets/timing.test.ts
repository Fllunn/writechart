import { expect, test } from "vitest";
import { flowchart } from "../../src/flowchart.ts";
import { limits } from "../../src/limits.ts";
import { randomProgram } from "../test-support/random-program.ts";
import { parsePython } from "../test-support/parse-python.ts";

// Spec «Время укладки»: схема предельного размера с разбиением строится меньше чем за 500 мс.
// Прогрев, затем лучший из трёх замеров: случайные паузы раннера CI не роняют тест.
test("2000 блоков с разбиением на листы — меньше 500 мс", async () => {
  let statements = 1700;
  let code = randomProgram(2000, { statements, functions: true });
  let root = await parsePython(code);
  let result = flowchart(root, { splitSheets: true });
  // Подбираем размер под предел: блоков чуть меньше лимита.
  const blocks = (svg: string) => svg.match(/data-block-id=/g)?.length ?? 0;
  const count = () => (result.sheets ?? []).reduce((sum, sheet) => sum + blocks(sheet.svg), 0);
  while (result.errors.length > 0 || count() > limits.blocks) {
    statements -= 50;
    code = randomProgram(2000, { statements, functions: true });
    root = await parsePython(code);
    result = flowchart(root, { splitSheets: true });
  }
  expect(count()).toBeGreaterThan(limits.blocks * 0.9);

  const times: number[] = [];
  for (let run = 0; run < 3; run++) {
    const start = performance.now();
    flowchart(root, { splitSheets: true });
    times.push(performance.now() - start);
  }
  expect(Math.min(...times)).toBeLessThan(500);
}, 30_000);
