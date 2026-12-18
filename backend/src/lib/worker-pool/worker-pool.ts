// Пул потоков worker_threads: построение схем вне потока приёма запросов (design, «Пул»).
// Очередь с потолком: полная — сразу отказ. Задача дольше таймаута убивает поток, его место
// занимает новый, и пул продолжает работать.
import { Worker, type ResourceLimits } from "node:worker_threads";
import type { WorkerReply, WorkerTask } from "./worker-protocol.ts";

/** Очередь полна: сервер занят. */
export class PoolBusyError extends Error {
  override name = "PoolBusyError";
}

/** Задача не уложилась в таймаут; поток заменён. */
export class PoolTimeoutError extends Error {
  override name = "PoolTimeoutError";
}

export interface WorkerPoolOptions {
  /** Файл потока: вызывает `serveWorker`. */
  readonly url: URL;
  /** Потоков; по умолчанию 1. */
  readonly size?: number;
  /** Сколько задач ждёт, пока потоки заняты. */
  readonly maxQueue: number;
  readonly timeoutMs: number;
  readonly resourceLimits?: ResourceLimits;
}

export interface WorkerPool<Input, Output> {
  run(input: Input): Promise<Output>;
  /** Задач в очереди, без выполняемых. */
  readonly queued: number;
  close(): Promise<void>;
}

interface Job<Input, Output> {
  readonly input: Input;
  readonly resolve: (value: Output) => void;
  readonly reject: (error: Error) => void;
}

interface Slot<Input, Output> {
  worker: Worker;
  job?: Job<Input, Output> & { readonly id: number; readonly timer: NodeJS.Timeout };
}

interface WorkerEvents<Output> {
  reply(reply: WorkerReply<Output>): void;
  /** Ошибка потока или его выход (`exited`). */
  fail(error: Error, exited: boolean): void;
}

function startWorker<Output>(
  url: URL,
  resourceLimits: ResourceLimits | undefined,
  events: WorkerEvents<Output>,
): Worker {
  const worker = new Worker(url, resourceLimits ? { resourceLimits } : {});
  worker.unref();
  worker.on("message", (reply: WorkerReply<Output>) => events.reply(reply));
  worker.on("error", (error) => events.fail(error, false));
  worker.on("exit", (code) =>
    events.fail(new Error(`Поток построения завершился с кодом ${code}`), true),
  );
  return worker;
}

/** Старый поток больше ничего не сообщает пулу и завершается. */
function retire(worker: Worker): void {
  worker.removeAllListeners();
  worker.on("error", () => {});
  void worker.terminate();
}

export function createWorkerPool<Input, Output>(
  options: WorkerPoolOptions,
): WorkerPool<Input, Output> {
  const { url, size = 1, maxQueue, timeoutMs, resourceLimits } = options;
  const queue: Job<Input, Output>[] = [];
  let nextId = 0;
  let closed = false;

  function finish(slot: Slot<Input, Output>, settle: (job: Job<Input, Output>) => void): void {
    const { job } = slot;
    if (!job) return;
    clearTimeout(job.timer);
    slot.job = undefined;
    settle(job);
    next(slot);
  }

  /** Поток упал или завис: задача получает ошибку, на его месте новый поток. */
  function replace(slot: Slot<Input, Output>, error: Error): void {
    retire(slot.worker);
    slot.worker = spawn(slot);
    finish(slot, (job) => job.reject(error));
  }

  function spawn(slot: Slot<Input, Output>): Worker {
    return startWorker<Output>(url, resourceLimits, {
      reply(reply) {
        if (reply.id !== slot.job?.id) return;
        finish(slot, (job) =>
          reply.ok ? job.resolve(reply.value) : job.reject(new Error(reply.message)),
        );
      },
      fail(error, exited) {
        if (!exited || !closed) replace(slot, error);
      },
    });
  }

  function start(slot: Slot<Input, Output>, job: Job<Input, Output>): void {
    const id = ++nextId;
    const timer = setTimeout(
      () => replace(slot, new PoolTimeoutError(`Построение дольше ${timeoutMs} мс`)),
      timeoutMs,
    );
    slot.job = { ...job, id, timer };
    slot.worker.postMessage({ id, input: job.input } satisfies WorkerTask<Input>);
  }

  function next(slot: Slot<Input, Output>): void {
    const job = queue.shift();
    if (job && !closed) start(slot, job);
  }

  const slots: Slot<Input, Output>[] = Array.from({ length: size }, () => {
    const slot = {} as Slot<Input, Output>;
    slot.worker = spawn(slot);
    return slot;
  });

  return {
    run(input) {
      return new Promise<Output>((resolve, reject) => {
        if (closed) {
          reject(new Error("Пул закрыт"));
          return;
        }
        const job = { input, resolve, reject };
        const idle = slots.find((slot) => !slot.job);
        if (idle) start(idle, job);
        else if (queue.length >= maxQueue) reject(new PoolBusyError("Очередь построения полна"));
        else queue.push(job);
      });
    },
    get queued() {
      return queue.length;
    },
    async close() {
      closed = true;
      for (const job of queue.splice(0)) job.reject(new Error("Пул закрыт"));
      await Promise.all(
        slots.map((slot) => {
          finish(slot, (job) => job.reject(new Error("Пул закрыт")));
          return slot.worker.terminate();
        }),
      );
    },
  };
}
