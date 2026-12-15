import type { FlowchartAppearance } from "@writechart/core/flowchart";
import { useState } from "react";

export const appearanceStorageKey = "writechart:flowchart-appearance";

export interface AppearanceSettings {
  readonly preset: "gost" | "custom";
  readonly custom: Required<FlowchartAppearance>;
}

const defaults: AppearanceSettings = {
  preset: "gost",
  custom: { arrows: "gost", branchLabels: "lowercase", startLabel: "", endLabel: "" },
};

function isCustom(value: unknown): value is AppearanceSettings["custom"] {
  return (
    typeof value === "object" &&
    value !== null &&
    "arrows" in value &&
    (value.arrows === "gost" || value.arrows === "all") &&
    "branchLabels" in value &&
    (value.branchLabels === "lowercase" ||
      value.branchLabels === "capitalized" ||
      value.branchLabels === "signs") &&
    "startLabel" in value &&
    typeof value.startLabel === "string" &&
    "endLabel" in value &&
    typeof value.endLabel === "string"
  );
}

function readSettings(): AppearanceSettings {
  try {
    const stored = globalThis.localStorage.getItem(appearanceStorageKey);
    if (stored === null) return defaults;
    const value: unknown = JSON.parse(stored);
    if (typeof value !== "object" || value === null || !("preset" in value)) return defaults;
    const { preset } = value;
    if ((preset === "gost" || preset === "custom") && "custom" in value && isCustom(value.custom)) {
      return { preset, custom: value.custom };
    }
  } catch {
    // Сбросить недоступные или повреждённые настройки.
  }
  return defaults;
}

export function useFlowchartAppearance() {
  const [settings, setSettings] = useState(readSettings);
  function update(next: AppearanceSettings) {
    setSettings(next);
    try {
      globalThis.localStorage.setItem(appearanceStorageKey, JSON.stringify(next));
    } catch {
      // Текущий набор действует до перезагрузки.
    }
  }
  return { settings, update };
}
