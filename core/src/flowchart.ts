// Одна функция для фронта: дерево разбора → SVG листов схемы, предупреждения, ошибки.
import { convertCSharp } from "./languages/csharp.ts";
import { convertPython } from "./languages/python.ts";
import type { SyntaxNode } from "./languages/syntax-node.ts";
import { layout, layoutParts, type LayoutOptions } from "./layout/layout.ts";
import { splitSheets } from "./sheets/sheets.ts";
import type { Diagnostic } from "./structure.ts";
import { formatNumber } from "./svg/svg-builder.ts";
import { renderSvg } from "./svg/render-svg.ts";

export type { Diagnostic } from "./structure.ts";
export type { SyntaxNode } from "./languages/syntax-node.ts";
export { checkCodeLength, limits } from "./limits.ts";

export type FlowchartLanguage = "python" | "csharp";

export interface FlowchartOptions {
  /** Язык дерева разбора. По умолчанию Python. */
  readonly language?: FlowchartLanguage;
  readonly layout?: Partial<LayoutOptions>;
  /** Показывать комментарии `#` из кода. По умолчанию выключено: SVG как без комментариев. */
  readonly comments?: boolean;
  /**
   * Разбивать схему на листы для отчёта (страница 165 × 257 мм, шрифт 2,5–3,5 мм) с соединителями.
   * По умолчанию выключено: один лист в масштабе 1:1, SVG как без параметра.
   */
  readonly splitSheets?: boolean;
}

/** Лист схемы: SVG и его размер в отчёте, мм. */
export interface FlowchartSheet {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
}

export interface FlowchartResult {
  /** Листы схемы по порядку; `null`, если есть ошибки. Без разбиения — один лист. */
  readonly sheets: readonly FlowchartSheet[] | null;
  readonly warnings: readonly Diagnostic[];
  readonly errors: readonly Diagnostic[];
}

/** Размер листа с тем же округлением, что `width`/`height` в его SVG: числа и разметка совпадают. */
const size = (value: number) => Number(formatNumber(value));

/** Схема по корню дерева разбора. Ошибка в коде или лимит — ошибки и нет листов. */
export function flowchart(root: SyntaxNode, options: FlowchartOptions = {}): FlowchartResult {
  const structure =
    options.language === "csharp"
      ? convertCSharp(root)
      : convertPython(root, { comments: options.comments === true });
  if (!structure.ok) return { sheets: null, warnings: [], errors: structure.errors };
  if (options.splitSheets !== true) {
    const drawing = layout(structure.program, options.layout);
    return {
      sheets: [
        { svg: renderSvg(drawing), width: size(drawing.width), height: size(drawing.height) },
      ],
      warnings: structure.warnings,
      errors: [],
    };
  }
  const { sheets, warnings } = splitSheets(layoutParts(structure.program, options.layout));
  return {
    sheets: sheets.map(({ drawing, scale }) => ({
      svg: renderSvg(drawing, scale),
      width: size(drawing.width * scale),
      height: size(drawing.height * scale),
    })),
    warnings: [...structure.warnings, ...warnings],
    errors: [],
  };
}
