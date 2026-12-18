// Помощник тестов: JSON-RPC запросы к /mcp так, как их шлют клиенты спеки 2026-07-28.
import type { Express } from "express";
import request from "supertest";

export const modernVersion = "2026-07-28";

let nextId = 0;

function body(method: string, params: Record<string, unknown>) {
  return {
    jsonrpc: "2.0",
    id: ++nextId,
    method,
    params: {
      ...params,
      _meta: {
        "io.modelcontextprotocol/protocolVersion": modernVersion,
        "io.modelcontextprotocol/clientInfo": { name: "test", version: "1.0.0" },
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  };
}

/** `tools/list` или `tools/call` по спеке 2026-07-28: конверт `_meta` и заголовки Mcp-*. */
export function mcpRequest(
  app: Express,
  method: "tools/list" | "tools/call" | "subscriptions/listen",
  params = {},
  ip = "203.0.113.1",
) {
  const name = (params as { name?: string }).name;
  const req = request(app)
    .post("/mcp")
    .set("Accept", "application/json, text/event-stream")
    .set("X-Forwarded-For", ip)
    .set("MCP-Protocol-Version", modernVersion)
    .set("Mcp-Method", method);
  return (name ? req.set("Mcp-Name", name) : req).send(body(method, params));
}

export interface ToolResult {
  readonly content: readonly (
    | { readonly type: "text"; readonly text: string }
    | { readonly type: "image"; readonly data: string; readonly mimeType: string }
  )[];
  readonly isError?: boolean;
}

export async function callTool(
  app: Express,
  name: string,
  args: Record<string, unknown>,
  ip?: string,
) {
  const res = await mcpRequest(app, "tools/call", { name, arguments: args }, ip);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}: ${res.text}`);
  return (res.body as { result: ToolResult }).result;
}

export const textOf = (result: ToolResult) =>
  result.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("\n");
