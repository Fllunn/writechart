import { readItem, writeItem } from "@/lib/safe-storage";
import { steps, type ActiveStep } from "./steps";

const key = "writechart:onboarding";
const version = 1;
export type Progress =
  | { status: "new" | "dismissed" | "completed" }
  | (ActiveStep & { status: "paused" | "active" });

export function readProgress(): Progress {
  const empty = { status: "new" } as const;
  try {
    const value: unknown = JSON.parse(readItem(key) ?? "null");
    if (
      !value ||
      typeof value !== "object" ||
      !("version" in value) ||
      typeof value.version !== "number" ||
      !Number.isInteger(value.version) ||
      value.version < 1 ||
      !("status" in value)
    )
      return empty;
    const { status } = value;
    if (status === "dismissed" || status === "completed") return { status };
    if (
      (status !== "active" && status !== "paused") ||
      !("step" in value) ||
      typeof value.step !== "string"
    )
      return empty;
    const item = steps.find((s) => s.id === value.step);
    if (!item && value.version === version) return empty;
    return { status, step: item?.id ?? steps[0].id };
  } catch {
    return empty;
  }
}
export function saveProgress(progress: Progress) {
  const step = "step" in progress ? progress.step : undefined;
  return writeItem(key, JSON.stringify({ version, status: progress.status, step }));
}
