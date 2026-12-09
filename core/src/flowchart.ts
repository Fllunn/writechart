// Дерево разбора → чертежи листов и SVG, предупреждения, ошибки.
import type { DrawingPage } from "./drawing.ts";
import { convertCpp } from "./languages/cpp.ts";
import { convertPascal } from "./languages/pascal.ts";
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

export interface FlowchartOptions {
  /** Язык переданного дерева разбора. По умолчанию Python. */
  readonly language?: "python" | "pascal";
  readonly layout?: Partial<LayoutOptions>;
  /** Показывать комментарии `#` из кода. По умолчанию выключено: SVG как без комментариев. */
  readonly comments?: boolean;
  /**
   * Разбивать схему на листы для отчёта (страница 165 × 257 мм, шрифт 2,5–3,5 мм) с соединителями.
   * По умолчанию выключено: один лист в масштабе 1:1, SVG как без параметра.
   */
  readonly splitSheets?: boolean;
}

export type CppFlowchartOptions = Omit<FlowchartOptions, "language" | "comments"> & {
  /** Показывать строчные и блочные комментарии C++. По умолчанию выключено. */
  readonly comments?: boolean;
};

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

export interface PreparedFlowchart {
  /** Чертежи листов в порядке предпросмотра, `null` при ошибках. */
  readonly pages: readonly DrawingPage[] | null;
  readonly warnings: readonly Diagnostic[];
  readonly errors: readonly Diagnostic[];
}

/** Общая раскладка для предпросмотра и экспорта. */
export function prepareFlowchart(
  root: SyntaxNode,
  options: FlowchartOptions = {},
): PreparedFlowchart {
  const structure =
    options.language === "pascal"
      ? convertPascal(root, { comments: options.comments === true })
      : convertPython(root, { comments: options.comments === true });
  return prepareStructure(structure, options);
}

function prepareStructure(
  structure: ReturnType<typeof convertCpp>,
  options: Pick<FlowchartOptions, "layout" | "splitSheets">,
): PreparedFlowchart {
  if (!structure.ok) return { pages: null, warnings: [], errors: structure.errors };
  if (options.splitSheets !== true) {
    const drawing = layout(structure.program, options.layout);
    return {
      pages: [{ drawing, scale: 1 }],
      warnings: structure.warnings,
      errors: [],
    };
  }
  const { sheets, warnings } = splitSheets(layoutParts(structure.program, options.layout));
  return {
    pages: sheets,
    warnings: [...structure.warnings, ...warnings],
    errors: [],
  };
}

/** Размер листа с тем же округлением, что `width`/`height` в его SVG. */
const size = (value: number) => Number(formatNumber(value));

export function renderFlowchart({ pages, warnings, errors }: PreparedFlowchart): FlowchartResult {
  const sheets = pages?.map(({ drawing, scale }) => ({
    svg: renderSvg(drawing, scale),
    width: size(drawing.width * scale),
    height: size(drawing.height * scale),
  }));
  return { sheets: sheets ?? null, warnings, errors };
}

/** Схема по корню дерева разбора. Ошибка в коде или лимит — ошибки и нет листов. */
export function flowchart(root: SyntaxNode, options: FlowchartOptions = {}): FlowchartResult {
  return renderFlowchart(prepareFlowchart(root, options));
}

/** Схема по корню дерева разбора C++. */
export function flowchartCpp(root: SyntaxNode, options: CppFlowchartOptions = {}): FlowchartResult {
  return renderFlowchart(prepareStructure(convertCpp(root, options), options));
}
