// Случайные программы на Python для property-теста: свой генератор с фиксированным seed, без зависимостей.

/** Линейный конгруэнтный генератор (Numerical Recipes): одинаковый seed — одинаковая последовательность. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

interface Options {
  /** Сколько инструкций в программе (с вложенными). */
  readonly statements: number;
  /** Наибольшая вложенность конструкций. */
  readonly depth?: number;
  /** Доля функций среди инструкций верхнего уровня. */
  readonly functions?: boolean;
}

/** Программа примерно из `statements` инструкций: присваивания, ввод, вывод, if/else, while, for, def. */
export function randomProgram(seed: number, options: Options): string {
  const random = seededRandom(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
  const maxDepth = options.depth ?? 3;
  const names = ["a", "b", "n", "s", "x", "y", "total", "count"];
  let left = Math.max(1, options.statements);
  let functions = 0;

  const simple = (): string =>
    pick([
      () => `${pick(names)} = ${pick(names)} + ${Math.floor(random() * 10)}`,
      () => `${pick(names)} = int(input())`,
      () => `print(${pick(names)})`,
      () => `${pick(names)} += 1`,
      () => `${pick(names)} = ${pick(names)} * ${pick(names)} - 1`,
    ])();

  const block = (depth: number, budget: number): string[] => {
    const lines: string[] = [];
    let remaining = Math.max(1, budget);
    while (remaining > 0 && left > 0) {
      left -= 1;
      remaining -= 1;
      const indent = "    ".repeat(depth);
      const roll = random();
      if (depth === 0 && options.functions && roll > 0.9 && remaining > 2) {
        const inner = Math.min(remaining, 2 + Math.floor(random() * 6));
        functions += 1;
        lines.push(`def f${functions}(${pick(names)}):`);
        lines.push(...block(1, inner));
        lines.push(`    return ${pick(names)}`);
        remaining -= inner;
      } else if (depth < maxDepth && roll < 0.12 && remaining > 1) {
        const inner = Math.min(remaining, 1 + Math.floor(random() * 6));
        lines.push(`${indent}if ${pick(names)} > ${Math.floor(random() * 10)}:`);
        lines.push(...block(depth + 1, inner));
        remaining -= inner;
        if (random() < 0.5 && remaining > 0) {
          const other = Math.min(remaining, 1 + Math.floor(random() * 4));
          lines.push(`${indent}else:`);
          lines.push(...block(depth + 1, other));
          remaining -= other;
        }
      } else if (depth < maxDepth && roll < 0.2 && remaining > 1) {
        const inner = Math.min(remaining, 1 + Math.floor(random() * 6));
        lines.push(`${indent}while ${pick(names)} < ${pick(names)}:`);
        lines.push(...block(depth + 1, inner));
        remaining -= inner;
      } else if (depth < maxDepth && roll < 0.27 && remaining > 1) {
        const inner = Math.min(remaining, 1 + Math.floor(random() * 5));
        lines.push(`${indent}for i in range(${pick(names)}):`);
        lines.push(...block(depth + 1, inner));
        remaining -= inner;
      } else {
        lines.push(`${indent}${simple()}`);
      }
    }
    if (lines.length === 0) lines.push(`${"    ".repeat(depth)}${simple()}`);
    return lines;
  };

  return `${block(0, left).join("\n")}\n`;
}
