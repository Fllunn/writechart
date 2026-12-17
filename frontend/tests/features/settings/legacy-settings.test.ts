import { afterEach, expect, test, vi } from "vitest";
import {
  legacyAppearanceKey,
  legacyCommentsKey,
  legacySplitSheetsKey,
  readLegacySettings,
} from "@/features/settings/legacy-settings";
import { defaultSettings } from "@/features/settings/settings-model";
import { breakStorage, clearStorageAroundTests } from "../../support/memory-storage";

clearStorageAroundTests();
afterEach(() => vi.restoreAllMocks());

const stop = { arrows: "gost", branchLabels: "lowercase", startLabel: "", endLabel: "Стоп" };

test("прежних ключей нет — undefined", () => {
  expect(readLegacySettings()).toBeUndefined();
});

test("переносит «Показывать комментарии»", () => {
  localStorage.setItem(legacyCommentsKey, "true");
  expect(readLegacySettings()).toEqual({ ...defaultSettings, comments: true });
});

test("переносит «Разбивать на листы»", () => {
  localStorage.setItem(legacySplitSheetsKey, "false");
  expect(readLegacySettings()).toEqual({ ...defaultSettings, splitSheets: false });
});

test("переносит набор оформления", () => {
  localStorage.setItem(legacyAppearanceKey, JSON.stringify({ preset: "custom", custom: stop }));
  expect(readLegacySettings()).toEqual({
    ...defaultSettings,
    appearance: { preset: "custom", custom: stop },
  });
});

test.each(["{", '{"preset":"custom","custom":{}}'])("повреждённый набор %s → умолчание", (raw) => {
  localStorage.setItem(legacyAppearanceKey, raw);
  localStorage.setItem(legacyCommentsKey, "true");
  expect(readLegacySettings()).toEqual({ ...defaultSettings, comments: true });
});

test("хранилище недоступно — undefined", () => {
  breakStorage();
  expect(readLegacySettings()).toBeUndefined();
});
