import { useCallback, useState } from "react";

/** Флаг из `localStorage`. Хранилище недоступно (приватный режим, запрет) — значение по умолчанию. */
function readFlag(key: string, fallback: boolean): boolean {
  try {
    const stored = globalThis.localStorage.getItem(key);
    return stored === null ? fallback : stored === "true";
  } catch {
    return fallback;
  }
}

/** Флаг, который переживает перезагрузку страницы. Ошибки хранилища не мешают переключению. */
export function useStoredFlag(key: string, fallback: boolean): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => readFlag(key, fallback));
  const update = useCallback(
    (next: boolean) => {
      setValue(next);
      try {
        globalThis.localStorage.setItem(key, String(next));
      } catch {
        // Не запомнили — галочка работает до перезагрузки.
      }
    },
    [key],
  );
  return [value, update];
}
