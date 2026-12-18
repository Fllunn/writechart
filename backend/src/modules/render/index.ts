// Построение схем на сервере вне потока приёма запросов (design, «Пул»).
import type { ResourceLimits } from "node:worker_threads";
import { createWorkerPool, type WorkerPool } from "../../lib/worker-pool/worker-pool.ts";
import type { RenderJob, RenderResult } from "./render.ts";

export { PoolBusyError, PoolTimeoutError } from "../../lib/worker-pool/worker-pool.ts";
export type {
  RenderFormat,
  RenderItem,
  RenderJob,
  RenderLimits,
  RenderRequest,
  RenderResult,
} from "./render.ts";

export type RenderPool = WorkerPool<RenderJob, RenderResult>;

export interface RenderPoolOptions {
  readonly maxQueue: number;
  readonly timeoutMs: number;
  readonly resourceLimits?: ResourceLimits;
}

/** В сборке поток — отдельный файл dist/render-worker.js рядом с server.js. */
function workerUrl(): URL {
  const file = import.meta.url.endsWith(".js") ? "render-worker.js" : "render.worker.ts";
  return new URL(file, import.meta.url);
}

/** Один поток построения (второе ядро — приём запросов и nginx) с очередью и таймаутом. */
export function createRenderPool(options: RenderPoolOptions): RenderPool {
  return createWorkerPool<RenderJob, RenderResult>({ url: workerUrl(), size: 1, ...options });
}
