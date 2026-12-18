// Инструмент build_flowchart: код → листы блок-схемы по ГОСТ 19.701-90 в PNG, SVG или draw.io.
import type { CallToolResult } from "@modelcontextprotocol/server";
import type { Diagnostic } from "@writechart/core/flowchart";
import { z } from "zod";
import type { RenderItem, RenderLimits, RenderResult } from "../../render/index.ts";
import { toolError } from "../tool-errors.ts";

/** Лимиты MCP: только для MCP, сайт строит схемы в браузере со своими лимитами. */
export const mcpLimits: RenderLimits = { codeLength: 3000, blocks: 500, sheets: 20 };

/** Потолок ответа: PNG в base64 и тексты вместе. */
export const maxResponseBytes = 8 * 1024 * 1024;

export const languages = ["python", "pascal", "cpp", "csharp"] as const;

export const buildFlowchartInput = z.object({
  code: z
    .string()
    .max(mcpLimits.codeLength, `Код длиннее ${mcpLimits.codeLength} символов`)
    .describe(`Код программы, не длиннее ${mcpLimits.codeLength} символов.`),
  language: z
    .enum(languages)
    .default("python")
    .describe("Язык кода: python, pascal, cpp (C++) или csharp (C#)."),
  comments: z.boolean().default(true).describe("Показывать комментарии из кода на схеме."),
  split_sheets: z
    .boolean()
    .default(true)
    .describe("Разбивать схему на листы для отчёта (165 × 257 мм) с соединителями."),
  arrows: z
    .enum(["gost", "all"])
    .default("gost")
    .describe("Стрелки: gost — только вверх и влево, как в ГОСТ; all — на всех линиях."),
  branch_labels: z
    .enum(["lowercase", "capitalized", "signs"])
    .default("lowercase")
    .describe("Подписи выходов условия: «да/нет», «Да/Нет» или «+/−»."),
  start_label: z.string().max(100).default("").describe("Текст блока «Начало»; пусто — «Начало»."),
  end_label: z.string().max(100).default("").describe("Текст блока «Конец»; пусто — «Конец»."),
  format: z
    .enum(["png", "svg", "drawio"])
    .default("png")
    .describe(
      "png — картинка на каждый лист (300 dpi); svg — текст SVG на лист; drawio — один файл draw.io со всеми листами.",
    ),
});

export type BuildFlowchartInput = z.infer<typeof buildFlowchartInput>;

export const buildFlowchartDescription = [
  "Строит блок-схему алгоритма по коду по ГОСТ 19.701-90 (ЕСПД), как сайт Writechart.",
  "Языки: Python, Pascal, C++, C#.",
  `Лимиты: код до ${mcpLimits.codeLength} символов, до ${mcpLimits.blocks} блоков и ${mcpLimits.sheets} листов.`,
  "Ответ: сводка с предупреждениями и листы схемы. Ошибка в коде — сообщения с номерами строк, без листов.",
].join(" ");

const diagnostics = (title: string, list: readonly Diagnostic[]) =>
  list.length === 0 ? "" : `\n${title}:\n${list.map(({ message }) => `- ${message}`).join("\n")}`;

function content(item: RenderItem): CallToolResult["content"][number] {
  return item.type === "png"
    ? { type: "image", data: Buffer.from(item.data).toString("base64"), mimeType: "image/png" }
    : { type: "text", text: item.text };
}

const contentSize = (block: CallToolResult["content"][number]) =>
  block.type === "image" ? block.data.length : block.type === "text" ? block.text.length : 0;

/** Результат построения → ответ инструмента. */
export function buildFlowchartResult(result: RenderResult): CallToolResult {
  if (!result.ok) {
    return toolError(
      `Схема не построена.${diagnostics("Ошибки", result.errors)}${diagnostics("Предупреждения", result.warnings)}`,
    );
  }
  const sheets = result.items.map(content);
  const size = sheets.reduce((sum, block) => sum + contentSize(block), 0);
  if (size > maxResponseBytes) {
    return toolError("Ответ больше 8 МБ: выберите формат svg или drawio, либо сократите код.");
  }
  const summary = `Листов: ${result.sheets}, блоков: ${result.blocks}.${diagnostics("Предупреждения", result.warnings)}`;
  return { content: [{ type: "text", text: summary }, ...sheets] };
}
