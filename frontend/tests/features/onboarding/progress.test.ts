import { expect, test } from "vitest";
import { readProgress, saveProgress } from "@/features/onboarding/progress";
import { breakStorage, clearStorageAroundTests } from "../../support/memory-storage";
clearStorageAroundTests();
const key = "writechart:onboarding";
test("только статус, версия и идентификатор шага", () => {
  for (const status of ["paused", "active"] as const) {
    const state = { status, step: "settings" as const, code: "private" };
    saveProgress(state);
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
      version: 1,
      status,
      step: "settings",
    });
    expect(readProgress()).toEqual({ status, step: "settings" });
  }
});
test("новая версия сохраняет отказ и завершение, заменяет исчезнувший шаг первым", () => {
  for (const status of ["completed", "dismissed"] as const) {
    saveProgress({ status });
    expect(readProgress()).toEqual({ status });
    localStorage.setItem(key, JSON.stringify({ version: 2, status }));
    expect(readProgress()).toEqual({ status });
  }
  localStorage.setItem(key, JSON.stringify({ version: 2, status: "active", step: "removed" }));
  expect(readProgress()).toEqual({ status: "active", step: "code" });
});
test("повреждённая запись безопасна", () => {
  for (const data of [
    "{",
    "null",
    "{}",
    '{"version":1,"status":"active","step":"bad"}',
    '{"version":1,"status":"paused"}',
  ]) {
    localStorage.setItem(key, data);
    expect(readProgress()).toEqual({ status: "new" });
  }
});
test("браузер запрещает доступ", () => {
  breakStorage();
  expect(saveProgress({ status: "completed" })).toBe(false);
  expect(readProgress()).toEqual({ status: "new" });
});
