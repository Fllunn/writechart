// Значения прежней версии страницы: три отдельных ключа. Ключи не удаляются — при откате
// старая версия продолжит их читать.
import { readItem } from "@/lib/safe-storage";
import { defaultSettings, parseCustom, type Settings } from "./settings-model";

export const legacyCommentsKey = "writechart:show-comments";
export const legacySplitSheetsKey = "writechart:split-sheets";
export const legacyAppearanceKey = "writechart:flowchart-appearance";

const flag = (raw: string | null, fallback: boolean) => (raw === null ? fallback : raw === "true");

function appearance(raw: string | null): Settings["appearance"] {
  if (raw === null) return defaultSettings.appearance;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || !("preset" in value)) {
      return defaultSettings.appearance;
    }
    const custom = "custom" in value ? parseCustom(value.custom) : undefined;
    const { preset } = value;
    if ((preset === "gost" || preset === "custom") && custom) return { preset, custom };
  } catch {
    // Повреждённый набор — набор по умолчанию.
  }
  return defaultSettings.appearance;
}

/** Настройки из прежних ключей; ни одного ключа нет — `undefined`. */
export function readLegacySettings(): Settings | undefined {
  const comments = readItem(legacyCommentsKey);
  const splitSheets = readItem(legacySplitSheetsKey);
  const stored = readItem(legacyAppearanceKey);
  if (comments === null && splitSheets === null && stored === null) return undefined;
  return {
    ...defaultSettings,
    comments: flag(comments, defaultSettings.comments),
    splitSheets: flag(splitSheets, defaultSettings.splitSheets),
    appearance: appearance(stored),
  };
}
