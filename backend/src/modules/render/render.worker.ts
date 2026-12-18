// Поток построения: парсеры, грамматики и шрифты грузятся один раз на поток.
import { serveWorker } from "../../lib/worker-pool/worker-protocol.ts";
import { createRenderer, type RenderJob, type RenderResult } from "./render.ts";

const renderer = createRenderer();
// Сбой загрузки отдаётся каждой задаче ошибкой, а не роняет поток: иначе пул перезапускал бы его без конца.
renderer.catch(() => {});

serveWorker<RenderJob, RenderResult>(async (job) => (await renderer)(job));
