// localStorage в тестах: чистый на каждый тест, а при нужде — недоступный.
import { afterEach, beforeEach, vi } from "vitest";

/** Чистит `localStorage` до и после каждого теста файла. */
export function clearStorageAroundTests() {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());
}

/** Хранилище недоступно: чтение и запись бросают, как в приватном режиме браузера. */
export function breakStorage() {
  const unavailable = () => {
    throw new Error("storage unavailable");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(unavailable);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(unavailable);
}
