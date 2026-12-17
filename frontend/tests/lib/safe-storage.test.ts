import { afterEach, expect, test, vi } from "vitest";
import { readItem, writeItem } from "@/lib/safe-storage";
import { breakStorage, clearStorageAroundTests } from "../support/memory-storage";

clearStorageAroundTests();
afterEach(() => vi.restoreAllMocks());

test("читает и пишет значение", () => {
  expect(readItem("k")).toBeNull();
  expect(writeItem("k", "v")).toBe(true);
  expect(readItem("k")).toBe("v");
});

test("недоступное хранилище: чтение даёт null, запись — false, исключений нет", () => {
  breakStorage();
  expect(readItem("k")).toBeNull();
  expect(writeItem("k", "v")).toBe(false);
});

test("ошибка записи при доступном чтении", () => {
  localStorage.setItem("k", "старое");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("quota", "QuotaExceededError");
  });
  expect(writeItem("k", "новое")).toBe(false);
  expect(readItem("k")).toBe("старое");
});
