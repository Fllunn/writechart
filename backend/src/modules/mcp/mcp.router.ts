// POST /mcp: удалённый MCP-сервер, Streamable HTTP без сессий (спека 2026-07-28 и stateless 2025-11-25).
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { Router } from "express";
import { clientIp, createIpHasher, type IpHasher } from "../../lib/http/client-ip.ts";
import type { RenderPool } from "../render/index.ts";
import { createCallGuard, type CallGuard } from "./call-guard.ts";
import { createMcpServer } from "./mcp-server.ts";

const responseModeNotice = "responseMode: 'json'";

export interface McpDeps {
  readonly pool: RenderPool;
  /** Лимиты на IP; по умолчанию 120 в минуту, 5000 в день, 10 одновременно. */
  readonly guard?: CallGuard;
  readonly hashIp?: IpHasher;
}

export function createMcpRouter({
  pool,
  guard = createCallGuard(),
  hashIp = createIpHasher(),
}: McpDeps): Router {
  const router = Router();
  // Тело уже разобрал express.json() приложения: больше 100 КБ — 413 до MCP.
  router.all("/mcp", async (req, res) => {
    const key = clientIp(req);
    const log = req.log;
    // Обработчик на запрос: инструментам нужен IP этого запроса для лимитов.
    const handler = createMcpHandler(
      () => createMcpServer({ key, client: hashIp(key), pool, guard, log }),
      {
        responseMode: "json",
        logger: {
          warn: (...args: unknown[]) => {
            const text = args.map(String).join(" ");
            // SDK предупреждает о responseMode «json» при каждом обработчике: выбор осознанный, шум в журнале.
            if (!text.startsWith(responseModeNotice)) log.warn(text);
          },
        },
        onerror: (error) => log.warn({ err: error }, "MCP request rejected"),
      },
    );
    try {
      await toNodeHandler(handler)(req, res, req.body);
    } finally {
      await handler.close();
    }
  });
  return router;
}
