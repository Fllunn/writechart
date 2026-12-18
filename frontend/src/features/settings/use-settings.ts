import { useCallback, useState } from "react";
import { readItem, writeItem } from "@/lib/safe-storage";
import { readLegacySettings } from "./legacy-settings";
import {
  defaultSettings,
  parseSettings,
  serializeSettings,
  settingsStorageKey,
  withDefaults,
  type Settings,
} from "./settings-model";

/** Настройки при открытии: новая запись, иначе перенос прежних ключей, иначе умолчания. */
function loadSettings(): Settings {
  const stored = parseSettings(readItem(settingsStorageKey));
  if (stored) return withDefaults(stored);
  const legacy = readLegacySettings();
  if (!legacy) return defaultSettings;
  writeItem(settingsStorageKey, serializeSettings(legacy));
  return legacy;
}

/** Настройки страницы. Запись не удалась — новое значение действует до перезагрузки. */
export function useSettings() {
  const [settings, setSettings] = useState(loadSettings);
  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((previous) => {
      const next = { ...previous, ...patch };
      writeItem(settingsStorageKey, serializeSettings(next));
      return next;
    });
  }, []);
  const reset = useCallback(() => {
    // Ширина разделителя не относится к диалогу настроек: «По умолчанию» её не меняет.
    setSettings((previous) => {
      const next = { ...defaultSettings, splitRatio: previous.splitRatio };
      writeItem(settingsStorageKey, serializeSettings(next));
      return next;
    });
  }, []);
  return { settings, update, reset };
}
