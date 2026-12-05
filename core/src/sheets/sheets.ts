// Укладка схемы в страницу отчёта: чертёж → разрезы → листы (design, решения 5 и 6; ADR-0021).
import type { Drawing, Shape } from "../drawing.ts";
import type { LayoutParts } from "../layout/layout.ts";
import type { Diagnostic } from "../structure.ts";
import {
  buildColumns,
  columnWidths,
  extentsOf,
  type Boundary,
  type Column,
  type Extent,
} from "./column.ts";
import { connectorLabel } from "./labels.ts";
import { contentSpan, cutLevels, type ConnectorSizes } from "./levels.ts";
import { partition, type PartCuts } from "./partition.ts";

export type Orientation = "portrait" | "landscape";

/** Текстовое поле страницы отчёта по ГОСТ 7.32 (поля 30/15/20/20 мм), мм. */
export const reportPage = { width: 165, height: 257 } as const;
/** Наименьший и наибольший кегль схемы в отчёте, мм. */
export const reportFont = { min: 2.5, max: 3.5 } as const;

export const frameOf = (orientation: Orientation) =>
  orientation === "portrait"
    ? { width: reportPage.width, height: reportPage.height }
    : { width: reportPage.height, height: reportPage.width };

export interface Sheet {
  /** Чертёж листа в масштабе 1:1. */
  readonly drawing: Drawing;
  /** Размер в отчёте = размер чертежа × масштаб. */
  readonly scale: number;
  readonly orientation: Orientation;
  /** Лист с куском, который нельзя разрезать: свой масштаб, шрифт меньше 2,5 мм. */
  readonly own?: "wide" | "tall";
}

export interface SheetsResult {
  readonly sheets: readonly Sheet[];
  readonly warnings: readonly Diagnostic[];
}

interface Part {
  readonly drawing: Drawing;
  readonly cuts: PartCuts;
  readonly extents: readonly Extent[];
  readonly orientation: Orientation;
  /** Шире альбомного листа при наименьшем шрифте: свои листы со своим масштабом. */
  readonly wide: boolean;
}

/** Колонка в плане листов: часть, границы и флаг куска без разреза. */
interface PlannedColumn {
  readonly part: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
  readonly tall: boolean;
}

interface PlannedSheet {
  readonly orientation: Orientation;
  readonly columns: PlannedColumn[];
  readonly own?: "wide" | "tall";
}

interface Settings {
  readonly margin: number;
  readonly columnGap: number;
  readonly sizes: ConnectorSizes;
  readonly minScale: number;
}

const boundaryOf = (part: Part, node: number): Boundary => {
  if (node < 0) return { y: part.cuts.top };
  if (node >= part.cuts.levels.length) return { y: part.cuts.bottom };
  const level = part.cuts.levels[node];
  return level ? { y: level.y, level } : { y: part.cuts.top };
};

/** Колонки части при наибольшей высоте колонки `limit`. */
function plan(
  part: Part,
  index: number,
  limit: number,
  tallLimit: number,
  settings: Settings,
): PlannedColumn[] {
  const { cuts, heights, overflow } = partition(part.cuts, limit);
  const nodes = [-1, ...cuts, part.cuts.levels.length];
  const widths = columnWidths(
    part.extents,
    nodes.map((node) => boundaryOf(part, node)),
    settings.sizes,
  );
  return heights.map((height, i) => {
    return {
      part: index,
      top: nodes[i] ?? -1,
      bottom: nodes[i + 1] ?? -1,
      width: widths[i] ?? 0,
      height,
      tall: (overflow[i] ?? false) && height > tallLimit + 1e-9,
    };
  });
}

/** Листы при общем масштабе `scale`; `undefined` — при этом масштабе колонка не помещается. */
function planSheets(
  parts: readonly Part[],
  scale: number,
  settings: Settings,
): PlannedSheet[] | undefined {
  const { margin, columnGap, minScale } = settings;
  const sheets: PlannedSheet[] = [];
  let current: PlannedSheet | undefined;
  let used = 0;
  for (const [index, part] of parts.entries()) {
    if (part.wide) {
      current = undefined;
      const own = Math.min(1, reportPage.height / part.drawing.width);
      const limit = reportPage.width / own - 2 * margin;
      for (const column of plan(part, index, limit, limit, settings)) {
        sheets.push({ orientation: "landscape", columns: [column], own: "wide" });
      }
      continue;
    }
    const frame = frameOf(part.orientation);
    const limit = frame.height / scale - 2 * margin;
    const tallLimit = frame.height / minScale - 2 * margin;
    const room = frame.width / scale - 2 * margin;
    for (const column of plan(part, index, limit, tallLimit, settings)) {
      if (column.tall) {
        current = undefined;
        sheets.push({ orientation: part.orientation, columns: [column], own: "tall" });
        continue;
      }
      // Кусок выше колонки, который помещается при меньшем шрифте, или колонка шире листа.
      if (column.height > limit + 1e-9 || column.width > room + 1e-9) return undefined;
      if (
        current &&
        current.orientation === part.orientation &&
        used + columnGap + column.width <= room + 1e-9
      ) {
        current.columns.push(column);
        used += columnGap + column.width;
      } else {
        current = { orientation: part.orientation, columns: [column] };
        sheets.push(current);
        used = column.width;
      }
    }
  }
  return sheets;
}

/** Чертёж листа: колонки слева направо с промежутком, у каждой своя ось фигур. */
function drawSheet(columns: readonly Column[], template: Drawing, settings: Settings): Drawing {
  const { margin, columnGap } = settings;
  const shapes: Shape[] = [];
  const lines: Drawing["lines"][number][] = [];
  const labels: Drawing["labels"][number][] = [];
  const comments: Drawing["comments"][number][] = [];
  const connectors: Drawing["connectors"][number][] = [];
  const axes = new Map<string, number>();
  let left = margin;
  let height = 0;
  for (const [index, column] of columns.entries()) {
    const dx = left - column.minX;
    const dy = margin - column.top;
    const move = <T extends { readonly x: number; readonly y: number }>(p: T): T => ({
      ...p,
      x: p.x + dx,
      y: p.y + dy,
    });
    for (const shape of column.shapes) {
      // Оси фигур — в пределах колонки: одна ось в двух колонках стоит на разных x.
      const key = `${index}:${shape.axisId}`;
      const axisId = shape.axisId === undefined ? undefined : (axes.get(key) ?? axes.size + 1);
      if (axisId !== undefined) axes.set(key, axisId);
      shapes.push({ ...move(shape), ...(axisId === undefined ? {} : { axisId }) });
    }
    for (const line of column.lines) lines.push({ ...line, points: line.points.map(move) });
    for (const label of column.labels) labels.push(move(label));
    for (const comment of column.comments)
      comments.push({ ...move(comment), leader: comment.leader.map(move) });
    for (const connector of column.connectors) connectors.push(move(connector));
    left += column.maxX - column.minX + columnGap;
    height = Math.max(height, column.bottom - column.top);
  }
  return {
    ...template,
    width: left - columnGap + margin,
    height: height + 2 * margin,
    shapes,
    lines,
    labels,
    comments,
    connectors,
  };
}

const fitScale = (drawing: Drawing, orientation: Orientation) => {
  const frame = frameOf(orientation);
  return Math.min(1, frame.width / drawing.width, frame.height / drawing.height);
};

/** Листы схемы для отчёта. Один и тот же вход даёт те же листы. */
export function splitSheets(input: LayoutParts): SheetsResult {
  const { whole, options } = input;
  const k = options.style.size;
  const minScale = reportFont.min / k;
  const settings: Settings = {
    margin: options.margin,
    columnGap: (20 / 7) * k,
    sizes: { diameter: 2 * k, step: options.step, gap: options.gap },
    minScale,
  };

  // Весь чертёж помещается в один лист.
  const portrait = fitScale(whole, "portrait");
  if (portrait >= minScale - 1e-9) {
    return { sheets: [{ drawing: whole, scale: portrait, orientation: "portrait" }], warnings: [] };
  }
  if (whole.width > reportPage.width / minScale) {
    const landscape = fitScale(whole, "landscape");
    if (landscape >= minScale - 1e-9)
      return {
        sheets: [{ drawing: whole, scale: landscape, orientation: "landscape" }],
        warnings: [],
      };
  }

  const parts: Part[] = input.parts.map((drawing) => {
    const span = contentSpan(drawing);
    const width = drawing.width + settings.sizes.diameter;
    return {
      drawing,
      cuts: {
        top: span.top,
        bottom: span.bottom,
        levels: cutLevels(drawing, options.gap / 2, settings.sizes),
        shapeTops: drawing.shapes.map((s) => s.y).sort((a, b) => a - b),
      },
      extents: extentsOf(drawing),
      orientation: width > reportPage.width / minScale ? "landscape" : "portrait",
      wide: width > reportPage.height / minScale,
    };
  });

  // Меньше листов → крупнее шрифт: наименьшее число листов при наименьшем шрифте,
  // затем наибольший масштаб с тем же числом листов.
  const evaluate = (scale: number) => planSheets(parts, scale, settings);
  const smallest = evaluate(minScale);
  if (!smallest) throw new Error("схема не укладывается в листы при наименьшем шрифте");
  const count = smallest.length;
  let best = { scale: minScale, sheets: smallest };
  const atOne = evaluate(1);
  if (atOne && atOne.length === count) {
    best = { scale: 1, sheets: atOne };
  } else {
    let low = minScale;
    let high = 1;
    for (let step = 0; step < 14; step++) {
      const middle = (low + high) / 2;
      const sheets = evaluate(middle);
      if (sheets && sheets.length === count) {
        low = middle;
        best = { scale: middle, sheets };
      } else {
        high = middle;
      }
    }
  }

  // Чертежи листов: метки пар по порядку листов, колонок и разрезов.
  const labelsAt = new Map<string, string[]>();
  let pairs = 0;
  const boundary = (part: Part, partIndex: number, node: number): Boundary => {
    const base = boundaryOf(part, node);
    if (!base.level) return base;
    const key = `${partIndex}:${node}`;
    let labels = labelsAt.get(key);
    if (!labels) {
      labels = base.level.crossings.map(() => connectorLabel(pairs++));
      labelsAt.set(key, labels);
    }
    return { ...base, labels };
  };
  // Колонки одной части идут подряд: границы — верх первой и низ каждой. Метки раздаются
  // в порядке листов, затем колонки каждой части собираются за один проход.
  const boundariesOf = new Map<number, Boundary[]>();
  for (const planned of best.sheets) {
    for (const column of planned.columns) {
      const part = parts[column.part];
      if (!part) throw new Error("нет части");
      let list = boundariesOf.get(column.part);
      if (!list) {
        list = [boundary(part, column.part, column.top)];
        boundariesOf.set(column.part, list);
      }
      list.push(boundary(part, column.part, column.bottom));
    }
  }
  const built = new Map<number, Column[]>();
  for (const [index, list] of boundariesOf) {
    const part = parts[index];
    if (part) built.set(index, buildColumns(part.drawing, list, settings.sizes, options.arrowRule));
  }
  const taken = new Map<number, number>();
  const warnings: Diagnostic[] = [];
  const sheets = best.sheets.map((planned, index): Sheet => {
    const columns = planned.columns.map((column) => {
      const next = taken.get(column.part) ?? 0;
      taken.set(column.part, next + 1);
      const result = built.get(column.part)?.[next];
      if (!result) throw new Error("нет колонки");
      return result;
    });
    const drawing = drawSheet(columns, whole, settings);
    if (!planned.own) return { drawing, scale: best.scale, orientation: planned.orientation };
    const scale = fitScale(drawing, planned.orientation);
    if (scale < minScale - 1e-9) {
      const what = planned.own === "wide" ? "широкая" : "высокая";
      warnings.push({ message: `Лист ${index + 1}: шрифт меньше 2,5 мм — схема слишком ${what}` });
    }
    return { drawing, scale, orientation: planned.orientation, own: planned.own };
  });
  return { sheets, warnings };
}
