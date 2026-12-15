// Параметры раскладки и значения по умолчанию (design, решения 19–21).
import type { FlowchartAppearance } from "../appearance.ts";
import { arrowOnLeftOrUp, type ArrowRule } from "../drawing.ts";
import { tinos } from "./fonts/tinos.ts";
import { symbolRules, type SymbolRules } from "./symbol-geometry.ts";
import type { TextStyle } from "./symbols.ts";

export interface LayoutOptions {
  readonly style: TextStyle;
  readonly rules: SymbolRules;
  /** Вертикальный промежуток между фигурами, мм. */
  readonly gap: number;
  /** Отрезок от ромба вниз до следующей фигуры: на нём подпись «да», мм. */
  readonly exitGap: number;
  /** Боковая линия (ветка «нет», возврат, выход цикла) от края фигуры, мм. */
  readonly side: number;
  /** Шаг между соседними боковыми линиями, мм. */
  readonly step: number;
  /** Поле вокруг схемы, мм. */
  readonly margin: number;
  /** Толщина линий, мм. */
  readonly strokeWidth: number;
  /** Кегль подписей «да»/«нет» относительно основного. */
  readonly labelScale: number;
  readonly arrowRule: ArrowRule;
  readonly appearance?: FlowchartAppearance;
}

/** Кегль по умолчанию, мм: ряд шрифтов ЕСКД. Все размеры ниже — от него. */
export const defaultFontSize = 3.5;
const k = defaultFontSize;

export const defaultLayoutOptions: LayoutOptions = {
  style: { font: tinos, size: k, lineHeight: 1.25 * k, supScale: 0.7 },
  rules: symbolRules(k),
  gap: 1.4 * k,
  exitGap: 3.4 * k,
  side: 3 * k,
  step: 1.5 * k,
  margin: 1.5 * k,
  strokeWidth: k / 12,
  labelScale: 11 / 12,
  arrowRule: arrowOnLeftOrUp,
};

/** Отступы между фигурами и боковыми линиями. */
export type Spacing = Pick<LayoutOptions, "gap" | "exitGap" | "side" | "step">;
