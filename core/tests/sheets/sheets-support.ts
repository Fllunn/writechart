// Общее для тестов листов: чертежи частей по коду и размеры соединителей при стандартном кегле.
import { convertPython } from "../../src/languages/python.ts";
import { layoutParts, type LayoutParts } from "../../src/layout/layout.ts";
import type { ConnectorSizes } from "../../src/sheets/levels.ts";
import { parsePython } from "../test-support/parse-python.ts";

export async function partsOf(code: string, comments = false): Promise<LayoutParts> {
  const result = convertPython(await parsePython(code), { comments });
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return layoutParts(result.program);
}

export const sizesOf = ({ options }: LayoutParts): ConnectorSizes => ({
  diameter: 2 * options.style.size,
  step: options.step,
  gap: options.gap,
});

/** Последовательность из `count` присваиваний. */
export const assignments = (count: number, indent = "") =>
  Array.from({ length: count }, (_, i) => `${indent}x${i} = ${i}`).join("\n");

/** Цикл while с длинным телом: выше колонки при `count` ≳ 25. */
export const longWhile = (count: number) =>
  [
    "n = int(input())",
    "i = 0",
    "while i < n:",
    assignments(count, "    "),
    "    i += 1",
    "print(i)",
  ].join("\n");
