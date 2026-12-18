// Лимиты по умолчанию с запасом для группы за одним IP и журнал без шума SDK.
import { pino } from "pino";
import { afterAll, describe, expect, test } from "vitest";
import { createApp } from "../../app.ts";
import { createRenderPool } from "../render/index.ts";
import { callTool, mcpRequest } from "./test-support/mcp-client.ts";

const pool = createRenderPool({ maxQueue: 10, timeoutMs: 15_000 });
afterAll(() => pool.close());

describe("default limits", () => {
  test("a group behind one IP: 100 calls in a minute and 10 at once are all served", async () => {
    const app = createApp({ logger: pino({ level: "silent" }), mcp: { pool } });
    const call = () => callTool(app, "get_examples", { language: "python" }, "198.51.100.9");
    const parallel = await Promise.all(Array.from({ length: 10 }, call));
    for (const result of parallel) expect(result.isError).toBeFalsy();
    for (let i = 0; i < 90; i++) expect((await call()).isError).toBeFalsy();
  });
});

describe("log", () => {
  test("no SDK warning about responseMode on every request", async () => {
    const lines: string[] = [];
    const logger = pino({ level: "info" }, { write: (line: string) => lines.push(line) });
    const res = await mcpRequest(createApp({ logger, mcp: { pool } }), "tools/list");
    expect(res.status).toBe(200);
    expect(lines.join("\n")).not.toContain("responseMode");
  });
});
