import { sampleDocuments } from "@writechart/core/sample-code";
import { pino } from "pino";
import request from "supertest";
import { afterAll, describe, expect, test } from "vitest";
import { createApp } from "../../app.ts";
import { createLogger } from "../../lib/logger.ts";
import {
  PoolBusyError,
  PoolTimeoutError,
  createRenderPool,
  type RenderPool,
} from "../render/index.ts";
import { createCallGuard } from "./call-guard.ts";
import { callTool, mcpRequest, textOf } from "./test-support/mcp-client.ts";

const pool = createRenderPool({ maxQueue: 10, timeoutMs: 15_000 });
afterAll(() => pool.close());

const silent = createLogger({ level: "silent", pretty: false });
const appWith = (mcpPool: RenderPool = pool, logger = silent) =>
  createApp({
    logger,
    mcp: { pool: mcpPool, guard: createCallGuard({ perMinute: 100, perDay: 1000, concurrent: 1 }) },
  });
const app = appWith();

/** Пул, который всегда отвечает одной ошибкой: занятость и таймаут без нагрузки. */
const failingPool = (error: Error): RenderPool => ({
  run: () => Promise.reject(error),
  queued: 0,
  close: async () => {},
});

describe("POST /mcp", () => {
  test("tools/list gives build_flowchart and get_examples with descriptions and schemas", async () => {
    const res = await mcpRequest(app, "tools/list");
    expect(res.status).toBe(200);
    const tools = (
      res.body as {
        result: {
          tools: {
            name: string;
            description: string;
            inputSchema: { properties: Record<string, unknown> };
          }[];
        };
      }
    ).result.tools;
    expect(tools.map(({ name }) => name).sort()).toEqual(["build_flowchart", "get_examples"]);
    const build = tools.find(({ name }) => name === "build_flowchart");
    expect(build?.description).toContain("3000 символов");
    expect(Object.keys(build?.inputSchema.properties ?? {}).sort()).toEqual([
      "arrows",
      "branch_labels",
      "code",
      "comments",
      "end_label",
      "format",
      "language",
      "split_sheets",
      "start_label",
    ]);
  });

  test("a stateless 2025-11-25 client gets the tools too", async () => {
    const res = await request(app)
      .post("/mcp")
      .set("Accept", "application/json, text/event-stream")
      .set("MCP-Protocol-Version", "2025-11-25")
      .send({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(res.status).toBe(200);
    expect(res.text).toContain("build_flowchart");
  });

  test("body over 100 KB → 413 before MCP", async () => {
    const res = await mcpRequest(app, "tools/call", {
      name: "build_flowchart",
      arguments: { code: "x".repeat(101 * 1024) },
    });
    expect(res.status).toBe(413);
  });
});

describe("build_flowchart", () => {
  test("PNG by default: one image per sheet after the summary", async () => {
    const result = await callTool(app, "build_flowchart", { code: sampleDocuments.python });
    expect(result.isError).toBeFalsy();
    const [summary, ...sheets] = result.content;
    expect(summary?.type === "text" && summary.text).toMatch(/^Листов: 1, блоков: \d+\./);
    expect(sheets.length).toBe(1);
    expect(sheets.every((block) => block.type === "image" && block.mimeType === "image/png")).toBe(
      true,
    );
  });

  test("draw.io: one text with all sheets", async () => {
    const code = Array.from({ length: 150 }, (_, i) => `print(${i})`).join("\n");
    const result = await callTool(app, "build_flowchart", { code, format: "drawio" });
    expect(result.content).toHaveLength(2);
    const xml = result.content[1]?.type === "text" ? result.content[1].text : "";
    expect(xml).toMatch(/^<mxfile/);
    const sheets = Number(/Листов: (\d+)/.exec(textOf(result))?.[1]);
    expect(sheets).toBeGreaterThan(1);
    expect(xml.match(/<diagram /g)).toHaveLength(sheets);
  });

  test("SVG for another language with site settings", async () => {
    const result = await callTool(app, "build_flowchart", {
      code: sampleDocuments.pascal,
      language: "pascal",
      format: "svg",
      start_label: "Старт",
      branch_labels: "signs",
    });
    const svg = result.content[1]?.type === "text" ? result.content[1].text : "";
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain(">Старт<");
    expect(svg).toContain(">+<");
    expect(svg).not.toContain("data-");
  });

  test("syntax error: error with the message and its line, no sheets", async () => {
    const result = await callTool(app, "build_flowchart", { code: "x = 1\nif x >:\n    print(x)" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/Строка 2: /);
    expect(result.content.every((block) => block.type === "text")).toBe(true);
  });

  test("code of 3001 characters → «код длиннее 3000 символов»", async () => {
    const result = await callTool(app, "build_flowchart", { code: "x".repeat(3001) });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/код длиннее 3000 символов/i);
  });

  test("the 11th call in a minute from one IP → «слишком часто», others still served", async () => {
    const limited = createApp({
      logger: silent,
      mcp: { pool, guard: createCallGuard({ perMinute: 10, perDay: 200, concurrent: 1 }) },
    });
    const call = (ip: string) => callTool(limited, "get_examples", { language: "python" }, ip);
    for (let i = 0; i < 10; i++) expect((await call("198.51.100.1")).isError).toBeFalsy();
    const refused = await call("198.51.100.1");
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toMatch(/^Слишком часто/);
    expect((await call("198.51.100.2")).isError).toBeFalsy();
  });

  test("full queue → «сервер занят» at once", async () => {
    const result = await callTool(
      appWith(failingPool(new PoolBusyError("full"))),
      "build_flowchart",
      { code: "x = 1" },
    );
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/^Сервер занят/);
  });

  test("timeout → clear error", async () => {
    const result = await callTool(
      appWith(failingPool(new PoolTimeoutError("slow"))),
      "build_flowchart",
      { code: "x = 1" },
    );
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/слишком долго/);
  });

  test("other render failure → generic error without details", async () => {
    const result = await callTool(
      appWith(failingPool(new Error("secret detail"))),
      "build_flowchart",
      { code: "x = 1" },
    );
    expect(textOf(result)).not.toContain("secret detail");
    expect(result.isError).toBe(true);
  });
});

describe("get_examples", () => {
  test("Pascal: titles and code of the Pascal examples", async () => {
    const text = textOf(await callTool(app, "get_examples", { language: "pascal" }));
    expect(text).toContain("## Сумма чётных чисел");
    expect(text).toContain("## Сложение двух чисел");
    expect(text).toContain("program SumEven;");
    expect(text).toContain("```pascal");
  });
});

describe("log", () => {
  test("a build_flowchart line has language, size, time, blocks and IP hash — no code, no IP", async () => {
    const lines: string[] = [];
    const logger = pino({ level: "info" }, { write: (line: string) => lines.push(line) });
    const marker = "secret_variable_42";
    const result = await callTool(
      appWith(pool, logger),
      "build_flowchart",
      { code: `${marker} = 1`, format: "svg" },
      "203.0.113.77",
    );
    expect(result.isError).toBeFalsy();
    const all = lines.join("\n");
    expect(all).not.toContain(marker);
    expect(all).not.toContain("203.0.113.77");
    const call = lines
      .map((line) => JSON.parse(line) as { mcp?: Record<string, unknown> })
      .find((line) => line.mcp);
    expect(call?.mcp).toMatchObject({
      tool: "build_flowchart",
      language: "python",
      format: "svg",
      codeLength: marker.length + 4,
      blocks: 3,
      sheets: 1,
      ok: true,
    });
    expect(call?.mcp?.["client"]).toMatch(/^[0-9a-f]{16}$/);
    expect(call?.mcp?.["ms"]).toBeTypeOf("number");
  });
});
