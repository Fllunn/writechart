import { expect, test } from "vitest";
import {
  defaultSettings,
  parseSettings,
  serializeSettings,
} from "@/features/settings/settings-model";

const stop = {
  arrows: "all",
  branchLabels: "signs",
  startLabel: "Старт",
  endLabel: "Стоп",
} as const;
const saved = {
  comments: true,
  splitSheets: false,
  appearance: { preset: "custom", custom: stop },
};

test("нет записи — undefined", () => {
  expect(parseSettings(null)).toBeUndefined();
});

test("читает записанное", () => {
  expect(parseSettings(serializeSettings(saved as never))).toEqual(saved);
  expect(JSON.parse(serializeSettings(defaultSettings))).toEqual({
    version: 1,
    settings: defaultSettings,
  });
});

test.each([
  ["повреждённый JSON", "{"],
  ["не объект", "42"],
  ["неизвестная версия", JSON.stringify({ version: 2, settings: saved })],
  ["без версии", JSON.stringify({ settings: saved })],
  ["без настроек", JSON.stringify({ version: 1 })],
])("%s → умолчания", (_, raw) => {
  expect(parseSettings(raw)).toEqual(defaultSettings);
});

test("неверное поле получает умолчание, остальные сохраняются", () => {
  const raw = JSON.stringify({
    version: 1,
    settings: {
      ...saved,
      splitSheets: "нет",
      appearance: { preset: "custom", custom: { arrows: "x" } },
    },
  });
  expect(parseSettings(raw)).toEqual({
    comments: true,
    splitSheets: defaultSettings.splitSheets,
    appearance: { preset: "custom", custom: defaultSettings.appearance.custom },
  });
});

test("неизвестный набор → умолчание набора, свой набор сохраняется", () => {
  const raw = JSON.stringify({
    version: 1,
    settings: { ...saved, appearance: { preset: "чужой", custom: stop } },
  });
  expect(parseSettings(raw)?.appearance).toEqual({ preset: "gost", custom: stop });
});
