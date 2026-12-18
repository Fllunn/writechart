import { afterEach, describe, expect, test } from "vitest";
import type { TestTask } from "./fixtures/test.worker.ts";
import {
  createWorkerPool,
  PoolBusyError,
  PoolTimeoutError,
  type WorkerPool,
} from "./worker-pool.ts";

const url = new URL("./fixtures/test.worker.ts", import.meta.url);
let pool: WorkerPool<TestTask, string> | undefined;

function createPool(maxQueue = 2, timeoutMs = 2000) {
  pool = createWorkerPool<TestTask, string>({ url, maxQueue, timeoutMs });
  return pool;
}

afterEach(async () => {
  await pool?.close();
  pool = undefined;
});

describe("worker pool", () => {
  test("runs a task in a thread and returns its value", async () => {
    await expect(createPool().run({ kind: "echo", value: "hi" })).resolves.toBe("hi");
  });

  test("an error in the task comes back as a rejection, the pool keeps working", async () => {
    const pool = createPool();
    await expect(pool.run({ kind: "throw" })).rejects.toThrow("bad input");
    await expect(pool.run({ kind: "echo", value: "after" })).resolves.toBe("after");
  });

  test("full queue refuses at once with PoolBusyError", async () => {
    const pool = createPool(2);
    const running = pool.run({ kind: "sleep", ms: 300 });
    const queued = [pool.run({ kind: "echo", value: "1" }), pool.run({ kind: "echo", value: "2" })];
    expect(pool.queued).toBe(2);
    await expect(pool.run({ kind: "echo", value: "3" })).rejects.toBeInstanceOf(PoolBusyError);
    await expect(running).resolves.toBe("slept");
    await expect(Promise.all(queued)).resolves.toEqual(["1", "2"]);
  });

  test("a task over the timeout fails; the next task gets a fresh thread", async () => {
    const pool = createPool(2, 300);
    const stuck = pool.run({ kind: "spin" });
    const waiting = pool.run({ kind: "echo", value: "next" });
    await expect(stuck).rejects.toBeInstanceOf(PoolTimeoutError);
    await expect(waiting).resolves.toBe("next");
  });

  test("a crashed thread fails its task and is replaced", async () => {
    const pool = createPool();
    await expect(pool.run({ kind: "crash" })).rejects.toThrow(/кодом 3/);
    await expect(pool.run({ kind: "echo", value: "alive" })).resolves.toBe("alive");
  });

  test("close rejects waiting tasks and refuses new ones", async () => {
    const pool = createPool();
    const running = pool.run({ kind: "sleep", ms: 200 });
    const waiting = pool.run({ kind: "echo", value: "x" });
    const rejected = Promise.all([
      expect(running).rejects.toThrow("Пул закрыт"),
      expect(waiting).rejects.toThrow("Пул закрыт"),
    ]);
    await pool.close();
    await rejected;
    await expect(pool.run({ kind: "echo", value: "y" })).rejects.toThrow("Пул закрыт");
  });
});
