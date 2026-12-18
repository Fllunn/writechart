// Настройки страницы: одна запись с версией в localStorage, проверка каждого поля отдельно.
import type { FlowchartAppearance } from "@writechart/core/flowchart";

export const settingsStorageKey = "writechart:settings";
export const settingsVersion = 1;

export interface AppearanceSettings {
  readonly preset: "gost" | "custom";
  readonly custom: Required<FlowchartAppearance>;
}

export interface Settings {
  /** «Показывать комментарии из кода». */
  readonly comments: boolean;
  /** «Разбивать схему на листы». */
  readonly splitSheets: boolean;
  readonly appearance: AppearanceSettings;
  /** «Сетка» на листе. */
  readonly grid: boolean;
  /** «Размер шрифта» поля кода, px. */
  readonly editorFontSize: number;
  /** «Переносить длинные строки». */
  readonly wrapLines: boolean;
  /** «Анимация при выборе блока» при выделении блока. */
  readonly linkAnimation: boolean;
  /** Ширина области кода, % ширины окна. */
  readonly splitRatio: number;
}

/** Поля, добавленные после версии 1 без смены версии: в старой записи их нет. */
type AddedField = "grid" | "editorFontSize" | "wrapLines" | "linkAnimation" | "splitRatio";

/** Настройки из записи: добавленные поля — только если записаны и верны. */
export type StoredSettings = Omit<Settings, AddedField> & Partial<Pick<Settings, AddedField>>;

export const fontSizeRange = { min: 13, max: 22 } as const;
export const splitRatioRange = { min: 10, max: 90 } as const;
export const defaultSplitRatio = 39;

export const defaultSettings: Settings = {
  comments: true,
  splitSheets: true,
  appearance: {
    preset: "gost",
    custom: { arrows: "gost", branchLabels: "lowercase", startLabel: "", endLabel: "" },
  },
  grid: false,
  editorFontSize: 16,
  wrapLines: true,
  linkAnimation: true,
  splitRatio: defaultSplitRatio,
};

export function hasDefaultSettings(settings: Settings): boolean {
  const { appearance, ...rest } = settings;
  const { custom, preset } = defaultSettings.appearance;
  return (
    (Object.keys(rest) as (keyof typeof rest)[]).every(
      (key) => key === "splitRatio" || rest[key] === defaultSettings[key],
    ) &&
    appearance.preset === preset &&
    (Object.keys(custom) as (keyof typeof custom)[]).every(
      (key) => appearance.custom[key] === custom[key],
    )
  );
}

type Fields = Readonly<Record<string, unknown>>;

const isObject = (value: unknown): value is Fields => typeof value === "object" && value !== null;

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

const booleanOr = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : fallback;

const inRange = (value: unknown, { min, max }: { min: number; max: number }, integer: boolean) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= min &&
  value <= max &&
  (!integer || Number.isInteger(value));

/** Добавленные поля: верное значение сохраняется, неверное или отсутствующее пропускается. */
function parseAdded(fields: Fields): Partial<Pick<Settings, AddedField>> {
  const { grid, editorFontSize, wrapLines, linkAnimation, splitRatio } = fields;
  return {
    ...(typeof grid === "boolean" ? { grid } : {}),
    ...(inRange(editorFontSize, fontSizeRange, true) ? { editorFontSize } : {}),
    ...(typeof wrapLines === "boolean" ? { wrapLines } : {}),
    ...(typeof linkAnimation === "boolean" ? { linkAnimation } : {}),
    ...(inRange(splitRatio, splitRatioRange, false) ? { splitRatio } : {}),
  } as Partial<Pick<Settings, AddedField>>;
}

/** Полные настройки: недостающие добавленные поля — умолчания. */
export const withDefaults = (stored: StoredSettings): Settings => ({
  ...defaultSettings,
  ...stored,
});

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
export function parseSettings(raw: string | null): StoredSettings | undefined {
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
    ...parseAdded(record.settings),
  };
}

export const serializeSettings = (settings: Settings) =>
  JSON.stringify({ version: settingsVersion, settings });
