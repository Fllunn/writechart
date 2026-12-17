// localStorage без исключений наружу: приватный режим, запрет или переполнение не ломают страницу.

/** Значение по ключу; хранилище недоступно — `null`, как при пустом ключе. */
export function readItem(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Записать значение; `false` — хранилище не приняло запись. */
export function writeItem(key: string, value: string): boolean {
  try {
    globalThis.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
