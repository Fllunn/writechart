// Ошибки инструментов: результат с `isError` и понятной причиной, а не ошибка протокола —
// агент видит текст и может исправить вызов (design, «Лимиты»).
import type { CallToolResult } from "@modelcontextprotocol/server";
import { PoolBusyError, PoolTimeoutError } from "../render/index.ts";

export const toolMessages = {
  tooOften:
    "Слишком часто: не больше 120 вызовов в минуту, 5000 в день и 10 одновременно с одного адреса. Повторите позже.",
  busy: "Сервер занят, повторите позже.",
  timeout: "Построение заняло слишком долго: сократите код или выберите формат svg.",
  failed: "Не удалось построить схему, повторите позже.",
} as const;

export function toolError(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Сбой пула построения → текст для агента; подробности остаются в логе. */
export function poolErrorMessage(error: unknown): string {
  if (error instanceof PoolBusyError) return toolMessages.busy;
  if (error instanceof PoolTimeoutError) return toolMessages.timeout;
  return toolMessages.failed;
}
