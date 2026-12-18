// Сообщения между пулом и потоком.
import { parentPort } from "node:worker_threads";

export interface WorkerTask<Input> {
  readonly id: number;
  readonly input: Input;
}

export type WorkerReply<Output> =
  | { readonly id: number; readonly ok: true; readonly value: Output }
  | { readonly id: number; readonly ok: false; readonly message: string };

/** Сторона потока: каждая задача — вызов `handle`, ответ — значение или текст ошибки. */
export function serveWorker<Input, Output>(handle: (input: Input) => Output | Promise<Output>) {
  const port = parentPort;
  if (!port) throw new Error("serveWorker вызывается только в потоке");
  port.on("message", async ({ id, input }: WorkerTask<Input>) => {
    try {
      const value = await handle(input);
      port.postMessage({ id, ok: true, value } satisfies WorkerReply<Output>);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      port.postMessage({ id, ok: false, message } satisfies WorkerReply<Output>);
    }
  });
}
