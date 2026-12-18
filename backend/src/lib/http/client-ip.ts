import { createHmac, randomBytes } from "node:crypto";
import type { Request } from "express";

/**
 * IP клиента. За nginx Express берёт его из `X-Forwarded-For` (`trust proxy = 1`, бэкенд слушает
 * только 127.0.0.1); без прокси — адрес соединения.
 */
export function clientIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? "unknown";
}

export type IpHasher = (ip: string) => string;

/**
 * Хеш IP для логов. Соль случайна при каждом запуске: по логам видно, что вызовы с одного адреса,
 * но сам адрес не восстановить и не сопоставить между запусками.
 */
export function createIpHasher(salt: Uint8Array = randomBytes(32)): IpHasher {
  return (ip) => createHmac("sha256", salt).update(ip).digest("hex").slice(0, 16);
}
