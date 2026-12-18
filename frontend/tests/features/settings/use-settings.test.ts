import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { legacyCommentsKey, legacySplitSheetsKey } from "@/features/settings/legacy-settings";
import { defaultSettings, settingsStorageKey } from "@/features/settings/settings-model";
import { useSettings } from "@/features/settings/use-settings";
import { breakStorage, clearStorageAroundTests } from "../../support/memory-storage";

clearStorageAroundTests();
afterEach(() => vi.restoreAllMocks());

const stored = () => JSON.parse(localStorage.getItem(settingsStorageKey) ?? "null");

test("первое открытие — умолчания", () => {
  expect(renderHook(useSettings).result.current.settings).toEqual(defaultSettings);
});

test("запоминает выбранный и собственный набор независимо", () => {
  const { result, unmount } = renderHook(useSettings);
  expect(result.current.settings.appearance.preset).toBe("gost");
  const custom = { ...result.current.settings.appearance.custom, endLabel: "Стоп" };
  act(() => result.current.update({ appearance: { preset: "gost", custom } }));
  unmount();
  expect(renderHook(useSettings).result.current.settings.appearance).toEqual({
    preset: "gost",
    custom,
  });
});

test("update меняет только переданные поля", () => {
  const { result } = renderHook(useSettings);
  act(() => result.current.update({ comments: true }));
  act(() => result.current.update({ splitSheets: false }));
  expect(result.current.settings).toEqual({
    ...defaultSettings,
    comments: true,
    splitSheets: false,
  });
  expect(stored()).toEqual({ version: 1, settings: result.current.settings });
});

test("переносит прежние ключи в новую запись и не удаляет их", () => {
  localStorage.setItem(legacyCommentsKey, "true");
  localStorage.setItem(legacySplitSheetsKey, "false");
  const { result } = renderHook(useSettings);
  expect(result.current.settings).toEqual({
    ...defaultSettings,
    comments: true,
    splitSheets: false,
  });
  expect(stored()?.settings).toEqual(result.current.settings);
  expect(localStorage.getItem(legacyCommentsKey)).toBe("true");
  expect(localStorage.getItem(legacySplitSheetsKey)).toBe("false");
});

test("новая запись важнее прежних ключей", () => {
  localStorage.setItem(
    settingsStorageKey,
    JSON.stringify({ version: 1, settings: { ...defaultSettings, comments: false } }),
  );
  localStorage.setItem(legacyCommentsKey, "true");
  expect(renderHook(useSettings).result.current.settings.comments).toBe(false);
});

test.each(["{", JSON.stringify({ version: 99, settings: {} })])(
  "повреждённая запись %s → умолчания, настройки меняются",
  (raw) => {
    localStorage.setItem(settingsStorageKey, raw);
    const { result } = renderHook(useSettings);
    expect(result.current.settings).toEqual(defaultSettings);
    act(() => result.current.update({ comments: true }));
    expect(result.current.settings.comments).toBe(true);
  },
);

test("панель работает при недоступном хранилище", () => {
  breakStorage();
  const { result } = renderHook(useSettings);
  expect(result.current.settings.appearance.preset).toBe("gost");
  act(() =>
    result.current.update({
      appearance: { ...result.current.settings.appearance, preset: "custom" },
    }),
  );
  expect(result.current.settings.appearance.preset).toBe("custom");
});

test("ошибка записи — значение действует в памяти", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("quota", "QuotaExceededError");
  });
  const { result } = renderHook(useSettings);
  act(() => result.current.update({ splitSheets: false }));
  expect(result.current.settings.splitSheets).toBe(false);
  expect(localStorage.getItem(settingsStorageKey)).toBeNull();
});

test("reset возвращает умолчания и сохраняет ширину разделителя", () => {
  const { result } = renderHook(useSettings);
  act(() =>
    result.current.update({ comments: true, grid: true, editorFontSize: 20, splitRatio: 50 }),
  );
  act(() => result.current.reset());
  expect(result.current.settings).toEqual({ ...defaultSettings, splitRatio: 50 });
  expect(stored()?.settings).toEqual(result.current.settings);
});
