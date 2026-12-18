// Поток для тестов пула: эхо, ожидание, ошибка, бесконечный цикл, падение.
import { serveWorker } from "../worker-protocol.ts";

export type TestTask =
  | { readonly kind: "echo"; readonly value: string }
  | { readonly kind: "sleep"; readonly ms: number }
  | { readonly kind: "throw" }
  | { readonly kind: "spin" }
  | { readonly kind: "crash" };

serveWorker(async (task: TestTask) => {
  switch (task.kind) {
    case "echo":
      return task.value;
    case "sleep":
      await new Promise((resolve) => setTimeout(resolve, task.ms));
      return "slept";
    case "throw":
      throw new Error("bad input");
    case "spin":
      for (;;) {
        // Зависший поток: остановит только terminate().
      }
    case "crash":
      process.exit(3);
  }
});
