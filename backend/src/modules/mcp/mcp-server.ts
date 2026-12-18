// MCP-сервер одного HTTP-запроса: инструменты и лимиты клиента (design, «SDK»).
import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import type { Logger } from "../../lib/logger.ts";
import type { RenderPool, RenderRequest } from "../render/index.ts";
import type { CallGuard } from "./call-guard.ts";
import { poolErrorMessage, toolError } from "./tool-errors.ts";
import {
  buildFlowchartDescription,
  buildFlowchartInput,
  buildFlowchartResult,
  mcpLimits,
  type BuildFlowchartInput,
} from "./tools/build-flowchart.ts";
import {
  getExamplesDescription,
  getExamplesInput,
  getExamplesResult,
} from "./tools/get-examples.ts";

export interface McpCallContext {
  /** Ключ лимитов — IP клиента; в лог не пишется. */
  readonly key: string;
  /** Хеш IP для логов. */
  readonly client: string;
  readonly pool: RenderPool;
  readonly guard: CallGuard;
  readonly log: Logger;
}

const readOnly = { readOnlyHint: true, openWorldHint: false } as const;

function renderRequest(input: BuildFlowchartInput): RenderRequest {
  return {
    code: input.code,
    language: input.language,
    comments: input.comments,
    splitSheets: input.split_sheets,
    appearance: {
      arrows: input.arrows,
      branchLabels: input.branch_labels,
      startLabel: input.start_label,
      endLabel: input.end_label,
    },
    format: input.format,
  };
}

/** Построение в потоке и строка лога: язык, размер, время, блоки, хеш IP — без кода. */
async function buildFlowchart(
  ctx: McpCallContext,
  input: BuildFlowchartInput,
): Promise<CallToolResult> {
  const started = performance.now();
  const call = {
    tool: "build_flowchart",
    client: ctx.client,
    language: input.language,
    format: input.format,
    codeLength: input.code.length,
  };
  try {
    const result = await ctx.pool.run({ request: renderRequest(input), limits: mcpLimits });
    const ms = Math.round(performance.now() - started);
    const counts = result.ok ? { blocks: result.blocks, sheets: result.sheets } : {};
    ctx.log.info({ mcp: { ...call, ms, ok: result.ok, ...counts } }, "MCP tool call");
    return buildFlowchartResult(result);
  } catch (error) {
    const ms = Math.round(performance.now() - started);
    const reason = error instanceof Error ? error.name : "Error";
    ctx.log.warn({ mcp: { ...call, ms, ok: false, reason } }, "MCP tool call failed");
    return toolError(poolErrorMessage(error));
  }
}

export function createMcpServer(ctx: McpCallContext): McpServer {
  const server = new McpServer(
    { name: "writechart", version: "1.0.0" },
    // Набор инструментов не меняется: без listChanged поток subscriptions/listen закрывается сразу,
    // иначе каждый агент держит открытые SSE-потоки и съедает лимит соединений.
    { capabilities: { tools: { listChanged: false } } },
  );
  const refused = (tool: string) => () =>
    ctx.log.warn({ mcp: { tool, client: ctx.client } }, "MCP tool call refused: too often");

  server.registerTool(
    "build_flowchart",
    {
      title: "Блок-схема по коду",
      description: buildFlowchartDescription,
      inputSchema: buildFlowchartInput,
      annotations: readOnly,
    },
    (input) => ctx.guard.run(ctx.key, () => buildFlowchart(ctx, input), refused("build_flowchart")),
  );
  server.registerTool(
    "get_examples",
    {
      title: "Примеры кода",
      description: getExamplesDescription,
      inputSchema: getExamplesInput,
      annotations: readOnly,
    },
    (input) =>
      ctx.guard.run(
        ctx.key,
        async () => {
          ctx.log.info(
            { mcp: { tool: "get_examples", client: ctx.client, language: input.language } },
            "MCP tool call",
          );
          return getExamplesResult(input);
        },
        refused("get_examples"),
      ),
  );
  return server;
}
