import { expect, test } from "vitest";
import { convertPython } from "../../src/languages/python.ts";
import { layoutParts } from "../../src/layout/layout.ts";
import { limits } from "../../src/limits.ts";
import { splitSheets } from "../../src/sheets/sheets.ts";
import type { Program } from "../../src/structure.ts";
import { randomProgram } from "../test-support/random-program.ts";
import { parsePython } from "../test-support/parse-python.ts";

/** Структура случайной программы из `statements` инструкций; `undefined` — лимит превышен. */
async function programOf(statements: number): Promise<Program | undefined> {
  const code = randomProgram(2000, { statements, functions: true });
  const result = convertPython(await parsePython(code));
  return result.ok ? result.program : undefined;
}

// Spec «Время укладки»: укладка с разбиением (раскладка частей и листы) схемы предельного
// размера — меньше 500 мс. Разбор кода и отрисовка SVG сюда не входят.
// Прогрев, затем лучший из трёх замеров: случайные паузы раннера CI не роняют тест.
// Замер без счётчиков покрытия: `yarn coverage` файлы *.perf.test.ts пропускает, в CI их
// гоняет отдельный шаг `yarn test:perf` (ADR-0024).
test("укладка 2000 блоков с разбиением на листы — меньше 500 мс", async () => {
  // Подбираем размер под предел: блоков чуть меньше лимита.
  let statements = 1700;
  let program = await programOf(statements);
  while (!program || layoutParts(program).whole.shapes.length > limits.blocks) {
    statements -= 50;
    program = await programOf(statements);
  }
  expect(layoutParts(program).whole.shapes.length).toBeGreaterThan(limits.blocks * 0.9);

  const lay = (structure: Program) => splitSheets(layoutParts(structure));
  lay(program);
  const times: number[] = [];
  for (let run = 0; run < 3; run++) {
    const start = performance.now();
    lay(program);
    times.push(performance.now() - start);
  }
  expect(Math.min(...times)).toBeLessThan(500);
}, 30_000);
