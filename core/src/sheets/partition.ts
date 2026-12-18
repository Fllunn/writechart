// Разбиение части на колонки динамическим программированием по местам разреза (design, решение 4).
import { shapesAbove, type CutLevel } from "./levels.ts";

/** Часть, подготовленная к разбиению: края содержимого, места разреза, верхи фигур по возрастанию. */
export interface PartCuts {
  readonly top: number;
  readonly bottom: number;
  readonly levels: readonly CutLevel[];
  readonly shapeTops: readonly number[];
}

export interface Partition {
  /** Номера мест разреза (в `levels`) сверху вниз. */
  readonly cuts: readonly number[];
  /** Колонки выше `limit`: между соседними местами разреза выше колонки. */
  readonly overflow: readonly boolean[];
  /** Высоты колонок с местом под соединители. */
  readonly heights: readonly number[];
}

/**
 * Узлы: 0 — верх части, 1…m — места разреза, m + 1 — низ. Данные узлов не зависят от высоты
 * колонки, поэтому считаются один раз на часть, а не на каждую пробу масштаба.
 */
interface Nodes {
  readonly count: number;
  readonly y: Float64Array;
  /** Колонка начинается под входными соединителями разреза и кончается над выходными. */
  readonly spaceTop: Float64Array;
  readonly spaceBottom: Float64Array;
  readonly extra: Float64Array;
  /** Фигур с верхом выше узла. */
  readonly above: Int32Array;
}

const nodesCache = new WeakMap<PartCuts, Nodes>();

function nodesOf(part: PartCuts): Nodes {
  const cached = nodesCache.get(part);
  if (cached) return cached;
  const count = part.levels.length + 2;
  const nodes: Nodes = {
    count,
    y: new Float64Array(count),
    spaceTop: new Float64Array(count),
    spaceBottom: new Float64Array(count),
    extra: new Float64Array(count),
    above: new Int32Array(count),
  };
  nodes.y[0] = part.top;
  nodes.y[count - 1] = part.bottom;
  nodes.above[count - 1] = part.shapeTops.length;
  part.levels.forEach((level, index) => {
    const i = index + 1;
    nodes.y[i] = level.y;
    nodes.spaceTop[i] = level.connectorSpace + level.inPad;
    nodes.spaceBottom[i] = level.connectorSpace + level.outPad;
    nodes.extra[i] = level.extra;
    nodes.above[i] = shapesAbove(part.shapeTops, level.y);
  });
  nodesCache.set(part, nodes);
  return nodes;
}

const tolerance = 1e-9;

/**
 * Кратчайший путь по узлам с лексикографической стоимостью (колонки выше нормы, лишние пары,
 * колонки, `last`): `squares` — `last` как сумма квадратов высот, иначе как самая высокая колонка.
 */
function solve(nodes: Nodes, limit: number, normalLimit: number, squares: boolean): Partition {
  const { count, y, spaceTop, spaceBottom, extra, above } = nodes;
  const overflowCost = new Float64Array(count).fill(Infinity);
  const extraCost = new Float64Array(count);
  const columnsCost = new Float64Array(count);
  const lastCost = new Float64Array(count);
  const previous = new Int32Array(count).fill(-1);
  const overflowColumn = new Uint8Array(count);
  overflowCost[0] = 0;
  const height = (i: number, j: number) =>
    (y[j] ?? 0) - (y[i] ?? 0) + (spaceTop[i] ?? 0) + (spaceBottom[j] ?? 0);

  const relax = (i: number, j: number, h: number, overflow: boolean) => {
    const o = (overflowCost[i] ?? 0) + (overflow ? 1 : 0);
    const e = (extraCost[i] ?? 0) + (extra[j] ?? 0);
    const c = (columnsCost[i] ?? 0) + 1;
    // Учитываем и высоту отдельного листа, чтобы соседние шаги не уменьшали масштаб конструкции.
    const l = squares ? (lastCost[i] ?? 0) + h * h : Math.max(lastCost[i] ?? 0, h);
    const known = overflowCost[j] ?? Infinity;
    const better =
      o < known ||
      (o === known &&
        (e < (extraCost[j] ?? 0) ||
          (e === extraCost[j] &&
            (c < (columnsCost[j] ?? 0) || (c === columnsCost[j] && l < (lastCost[j] ?? 0))))));
    if (!better) return;
    overflowCost[j] = o;
    extraCost[j] = e;
    columnsCost[j] = c;
    lastCost[j] = l;
    previous[j] = i;
    overflowColumn[j] = overflow ? 1 : 0;
  };

  for (let i = 0; i < count - 1; i++) {
    if ((overflowCost[i] ?? Infinity) === Infinity) continue;
    const yi = y[i] ?? 0;
    const shapesI = above[i] ?? 0;
    let normal = false;
    let firstWithShapes = -1;
    for (let j = i + 1; j < count; j++) {
      if ((y[j] ?? 0) - yi > normalLimit + tolerance && firstWithShapes !== -1) break;
      if ((above[j] ?? 0) - shapesI < 2) continue;
      if (firstWithShapes === -1) firstWithShapes = j;
      const h = height(i, j);
      if (h <= normalLimit + tolerance) {
        normal = true;
        if (h <= limit + tolerance) relax(i, j, h, false);
      }
    }
    // Ни одна колонка из этого места не помещается: кусок до следующего места — колонка выше нормы.
    if (!normal && firstWithShapes !== -1)
      relax(i, firstWithShapes, height(i, firstWithShapes), true);
  }

  const cuts: number[] = [];
  const overflow: boolean[] = [];
  const heights: number[] = [];
  let node = count - 1;
  while (node > 0) {
    const from = previous[node] ?? -1;
    if (from < 0) throw new Error("нет разбиения части");
    overflow.unshift(overflowColumn[node] === 1);
    heights.unshift(height(from, node));
    if (from > 0) cuts.unshift(from - 1);
    node = from;
  }
  return { cuts, overflow, heights };
}

/**
 * Разбиение части на колонки не выше `limit`: меньше колонок выше нормы → меньше лишних пар
 * соединителей → меньше колонок → ниже самая высокая → меньше сумма квадратов высот.
 * При равенстве остаётся вариант, найденный первым: разрез выше.
 */
export function partition(part: PartCuts, limit: number): Partition {
  // Часть помещается в колонку целиком — без разрезов (spec «Подпрограммы на листах»).
  const whole = part.bottom - part.top;
  if (whole <= limit + tolerance) return { cuts: [], overflow: [false], heights: [whole] };
  const nodes = nodesOf(part);
  // Проход 1: наименьшая самая высокая колонка при лучших числе лишних пар и колонок.
  const first = solve(nodes, limit, limit, false);
  const highest = Math.max(0, ...first.heights.filter((_, i) => !first.overflow[i]));
  // Проход 2: колонки не выше найденной, ровнее по сумме квадратов.
  return solve(nodes, highest, limit, true);
}
