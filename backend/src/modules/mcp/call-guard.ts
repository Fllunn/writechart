// Лимиты на IP для каждого вызова инструмента: 10 в минуту, 200 в день, один одновременно.
import type { CallToolResult } from "@modelcontextprotocol/server";
import { createConcurrencyGate } from "../../lib/limits/concurrency.ts";
import { createRateLimiter } from "../../lib/limits/rate-limiter.ts";
import { toolError, toolMessages } from "./tool-errors.ts";

const minute = 60_000;

export interface CallGuard {
  /** Выполнить вызов клиента `key`, если он укладывается в лимиты, иначе ошибка «слишком часто». */
  run(
    key: string,
    call: () => Promise<CallToolResult>,
    onRefused?: () => void,
  ): Promise<CallToolResult>;
}

export interface CallGuardOptions {
  readonly perMinute: number;
  readonly perDay: number;
  readonly concurrent: number;
  readonly now?: () => number;
}

export const defaultCallLimits: CallGuardOptions = { perMinute: 10, perDay: 200, concurrent: 1 };

export function createCallGuard(options: CallGuardOptions = defaultCallLimits): CallGuard {
  const rate = createRateLimiter(
    [
      { limit: options.perMinute, ms: minute },
      { limit: options.perDay, ms: 24 * 60 * minute },
    ],
    options.now,
  );
  const gate = createConcurrencyGate(options.concurrent);
  return {
    async run(key, call, onRefused) {
      const refuse = () => {
        onRefused?.();
        return toolError(toolMessages.tooOften);
      };
      const release = gate.tryEnter(key);
      if (!release) return refuse();
      try {
        if (!rate.take(key)) return refuse();
        return await call();
      } finally {
        release();
      }
    },
  };
}
