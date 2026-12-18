// Долгих SSE-потоков нет: каждый запрос к /mcp заканчивается сразу (иначе nginx копит соединения).
import request from "supertest";
import { afterAll, describe, expect, test } from "vitest";
import { createApp } from "../../app.ts";
import { createLogger } from "../../lib/logger.ts";
import { createRenderPool } from "../render/index.ts";
import { mcpRequest } from "./test-support/mcp-client.ts";

const pool = createRenderPool({ maxQueue: 10, timeoutMs: 15_000 });
afterAll(() => pool.close());

const app = createApp({ logger: createLogger({ level: "silent", pretty: false }), mcp: { pool } });

describe("/mcp without long streams", () => {
  test("subscriptions/listen is acknowledged and closed at once, nothing honored", async () => {
    const res = await mcpRequest(app, "subscriptions/listen", {
      notifications: { toolsListChanged: true, promptsListChanged: true },
    }).timeout(3000);
    expect(res.status).toBe(200);
    expect(res.text).toContain("notifications/subscriptions/acknowledged");
    expect(res.text).toContain('"notifications":{}');
    expect(res.text).toContain('"resultType":"complete"');
  });

  test("tools/list does not promise list_changed notifications", async () => {
    const res = await request(app)
      .post("/mcp")
      .set("Accept", "application/json, text/event-stream")
      .set("MCP-Protocol-Version", "2025-11-25")
      .send({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-11-25",
          capabilities: {},
          clientInfo: { name: "test", version: "1.0.0" },
        },
      })
      .timeout(3000);
    expect(res.status).toBe(200);
    expect(res.text).toContain('"tools":{"listChanged":false}');
  });

  test.each(["get", "delete", "put"] as const)("%s /mcp → 405 with Allow: POST", async (method) => {
    const res = await request(app)
      [method]("/mcp")
      .set("Accept", "application/json, text/event-stream")
      .set("MCP-Protocol-Version", "2025-11-25")
      .timeout(3000);
    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe("POST");
  });
});
