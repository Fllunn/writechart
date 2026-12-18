// Код → листы схемы в PNG, SVG или draw.io. Логика схем — только в ядре; здесь разбор, лимиты
// и форматы. Модуль не знает про MCP: его сможет взять и REST (design, «Структура бэкенда»).
import { renderDrawio } from "@writechart/core/drawio";
import {
  prepareFlowchart,
  renderFlowchart,
  type Diagnostic,
  type FlowchartAppearance,
  type FlowchartLanguage,
  type PreparedFlowchart,
} from "@writechart/core/flowchart";
import { renderAssets, type RenderAssets } from "./assets.ts";
import { stripDataAttributes } from "./export-svg.ts";
import { createParsers } from "./parsers.ts";
import { createPngRenderer, pngSize, type PngRenderer } from "./png.ts";

export type RenderFormat = "png" | "svg" | "drawio";

export interface RenderRequest {
  readonly code: string;
  readonly language: FlowchartLanguage;
  readonly comments: boolean;
  readonly splitSheets: boolean;
  readonly appearance: FlowchartAppearance;
  readonly format: RenderFormat;
}

export interface RenderLimits {
  /** Символов в коде. */
  readonly codeLength: number;
  /** Блоков схемы на всех листах, вместе с «Начало» и «Конец». */
  readonly blocks: number;
  readonly sheets: number;
}

export type RenderItem =
  | { readonly type: "png"; readonly data: Uint8Array }
  | { readonly type: "text"; readonly text: string };

export type RenderResult =
  | {
      readonly ok: true;
      /** PNG и SVG — по элементу на лист, draw.io — один текст со всеми листами. */
      readonly items: readonly RenderItem[];
      readonly sheets: number;
      readonly blocks: number;
      readonly warnings: readonly Diagnostic[];
    }
  | {
      readonly ok: false;
      readonly errors: readonly Diagnostic[];
      readonly warnings: readonly Diagnostic[];
    };

export interface RenderJob {
  readonly request: RenderRequest;
  readonly limits: RenderLimits;
}

export type Renderer = (job: RenderJob) => RenderResult;

const failure = (message: string, warnings: readonly Diagnostic[] = []): RenderResult => ({
  ok: false,
  errors: [{ message }],
  warnings,
});

const blockCount = (pages: NonNullable<PreparedFlowchart["pages"]>) =>
  pages.reduce((sum, { drawing }) => sum + drawing.shapes.length, 0);

function renderItems(
  prepared: PreparedFlowchart & { pages: NonNullable<PreparedFlowchart["pages"]> },
  format: RenderFormat,
  png: PngRenderer,
): readonly RenderItem[] | string {
  if (format === "drawio") return [{ type: "text", text: renderDrawio(prepared.pages) }];
  const sheets = renderFlowchart(prepared).sheets ?? [];
  if (format === "svg") {
    return sheets.map(({ svg }) => ({ type: "text", text: stripDataAttributes(svg) }));
  }
  if (sheets.some(({ width, height }) => pngSize(width, height) === null)) {
    return "Лист слишком большой для PNG: разбейте схему на листы или выберите SVG";
  }
  return sheets.map(({ svg, width }) => ({ type: "png", data: png(svg, width) }));
}

/** Построение по готовым парсерам; поток создаёт его один раз (`createRenderer`). */
export function renderWith(
  parsers: Awaited<ReturnType<typeof createParsers>>,
  png: PngRenderer,
): Renderer {
  return ({ request, limits }) => {
    const { code, language, comments, splitSheets, appearance, format } = request;
    if (code.length > limits.codeLength) {
      return failure(`Код длиннее ${limits.codeLength} символов`);
    }
    const prepared = parsers.withTree(language, code, (root) =>
      prepareFlowchart(root, { language, comments, splitSheets, appearance }),
    );
    if (!prepared) return failure("Ошибка в коде");
    const { pages, warnings, errors } = prepared;
    if (pages === null) return { ok: false, errors, warnings };
    const blocks = blockCount(pages);
    if (blocks > limits.blocks) {
      return failure(`Схема больше ${limits.blocks} блоков: сократите код`, warnings);
    }
    if (pages.length > limits.sheets) {
      return failure(`Схема больше ${limits.sheets} листов: сократите код`, warnings);
    }
    const items = renderItems({ ...prepared, pages }, format, png);
    if (typeof items === "string") return failure(items, warnings);
    return { ok: true, items, sheets: pages.length, blocks, warnings };
  };
}

export async function createRenderer(assets: RenderAssets = renderAssets()): Promise<Renderer> {
  return renderWith(await createParsers(assets), createPngRenderer(assets.fonts));
}
