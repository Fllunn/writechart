// Выходы ромба и шестиугольника и размещение веток `if`.
import type { ExitLabel } from "../drawing.ts";

/** Выход ромба или шестиугольника. Подпись на чертеже — `exitLabel`. */
export type Branch = "yes" | "no";
export type Side = "left" | "right";

const labels: Readonly<Record<Branch, ExitLabel>> = { yes: "да", no: "нет" };

export const exitLabel = (branch: Branch): ExitLabel => labels[branch];
export const otherBranch = (branch: Branch): Branch => (branch === "yes" ? "no" : "yes");

/** Какая ветка `if` идёт вниз по оси и с какой стороны выходит другая. */
export interface IfPlacement {
  readonly down: Branch;
  readonly side: Side;
}

export const defaultIfPlacement: IfPlacement = { down: "yes", side: "right" };
