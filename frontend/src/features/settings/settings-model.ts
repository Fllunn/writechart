// Настройки страницы: одна запись с версией в localStorage, проверка каждого поля отдельно.
import type { FlowchartAppearance } from "@writechart/core/flowchart";

export const settingsStorageKey = "writechart:settings";
export const settingsVersion = 1;

export interface AppearanceSettings {
  readonly preset: "gost" | "custom";
  readonly custom: Required<FlowchartAppearance>;
}

export interface Settings {
  /** «Показывать комментарии». */
  readonly comments: boolean;
  /** «Разбивать на листы». */
  readonly splitSheets: boolean;
  readonly appearance: AppearanceSettings;
}

export const defaultSettings: Settings = {
  comments: false,
  splitSheets: true,
  appearance: {
    preset: "gost",
    custom: { arrows: "gost", branchLabels: "lowercase", startLabel: "", endLabel: "" },
  },
};

type Fields = Readonly<Record<string, unknown>>;

const isObject = (value: unknown): value is Fields => typeof value === "object" && value !== null;

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

const booleanOr = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : fallback;

/** Свой набор целиком: прежняя версия хранила его только полным. */
export function parseCustom(value: unknown): AppearanceSettings["custom"] | undefined {
  if (!isObject(value)) return undefined;
  const { arrows, branchLabels, startLabel, endLabel } = value;
  if (arrows !== "gost" && arrows !== "all") return undefined;
  if (branchLabels !== "lowercase" && branchLabels !== "capitalized" && branchLabels !== "signs") {
    return undefined;
  }
  if (typeof startLabel !== "string" || typeof endLabel !== "string") return undefined;
  return { arrows, branchLabels, startLabel, endLabel };
}

export function parseAppearance(value: unknown): AppearanceSettings {
  const fallback = defaultSettings.appearance;
  if (!isObject(value)) return fallback;
  return {
    preset: oneOf(value.preset, ["gost", "custom"], fallback.preset),
    custom: parseCustom(value.custom) ?? fallback.custom,
  };
}

/**
 * Настройки из записи. Записи нет — `undefined` (повод перенести прежние ключи). Запись не читается
 * или неизвестной версии — значения по умолчанию; неверное поле — умолчание только этого поля.
 */
export function parseSettings(raw: string | null): Settings | undefined {
  if (raw === null) return undefined;
  let record: unknown;
  try {
    record = JSON.parse(raw);
  } catch {
    return defaultSettings;
  }
  if (!isObject(record) || record.version !== settingsVersion || !isObject(record.settings)) {
    return defaultSettings;
  }
  const { comments, splitSheets, appearance } = record.settings;
  return {
    comments: booleanOr(comments, defaultSettings.comments),
    splitSheets: booleanOr(splitSheets, defaultSettings.splitSheets),
    appearance: parseAppearance(appearance),
  };
}

export const serializeSettings = (settings: Settings) =>
  JSON.stringify({ version: settingsVersion, settings });
