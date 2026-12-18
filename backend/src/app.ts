import { randomUUID } from "node:crypto";
import express from "express";
import type { Express, Router } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import type { Pool } from "./lib/db.ts";
import { errorHandler } from "./lib/http/error-handler.ts";
import { notFound } from "./lib/http/not-found.ts";
import type { Logger } from "./lib/logger.ts";
import { createHealthRouter } from "./modules/health/health.router.ts";
import { createMcpRouter, type McpDeps } from "./modules/mcp/index.ts";

// Опросы мониторинга не пишем в лог (ADR-0015).
const QUIET_PATHS = new Set(["/api/health", "/api/health/ready"]);

export type AppDeps = {
  /** Пул базы; без него (`DATABASE_URL` не задан) бэкенд работает без базы. */
  pool?: Pool;
  logger: Logger;
  /** MCP-сервер `/mcp`; без него адреса нет. */
  mcp?: McpDeps;
  /** Дополнительные маршруты под `/api` после основных; нужны тестам. */
  registerRoutes?: (router: Router) => void;
};

export function createApp({ pool, logger, mcp, registerRoutes }: AppDeps): Express {
  const app = express();
  // Бэкенд слушает 127.0.0.1 за nginx: IP клиента — последний адрес X-Forwarded-For.
  app.set("trust proxy", 1);

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const existing = req.headers["x-request-id"];
        if (typeof existing === "string" && existing !== "") return existing;
        const id = randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
      autoLogging: {
        ignore: (req) => QUIET_PATHS.has((req.url ?? "").split("?")[0] ?? ""),
      },
      // Без заголовков и адреса клиента: IP в лог не пишем (specs/mcp-server, «Код не сохраняется»).
      serializers: {
        req: (req: { id: unknown; method: unknown; url: unknown }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
      },
    }),
  );
  app.use(helmet());
  app.use(express.json());

  if (mcp) app.use(createMcpRouter(mcp));

  const api = express.Router();
  api.use(createHealthRouter(pool));
  registerRoutes?.(api);
  app.use("/api", api);
  app.use("/api", notFound);
  app.use(errorHandler);

  return app;
}
