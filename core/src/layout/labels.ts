// Подписи «да» и «нет» у выходов ромба и шестиугольника.
import type { Label } from "../drawing.ts";
import { textWidth } from "./fonts/font-metrics.ts";
import { exitLabel, type Branch } from "./branch.ts";
import type { LayoutOptions } from "./options.ts";

type LabelOptions = Pick<LayoutOptions, "style" | "labelScale" | "appearance">;

const labelSize = ({ style, labelScale }: LabelOptions) => style.size * labelScale;

function labelText(options: LabelOptions, branch: Branch): string {
  switch (options.appearance?.branchLabels) {
    case "capitalized":
      return branch === "yes" ? "Да" : "Нет";
    case "signs":
      return branch === "yes" ? "+" : "−";
    default:
      return exitLabel(branch);
  }
}

export function labelWidth(options: LabelOptions, branch: Branch): number {
  return textWidth(options.style.font, labelText(options, branch), labelSize(options));
}

/** Подпись у нижнего выхода — справа от линии на середине отрезка `top`…`bottom`. */
export function downLabel(
  options: LabelOptions,
  top: number,
  bottom: number,
  branch: Branch = "yes",
): Label {
  const size = labelSize(options);
  return { x: 0.35 * size, y: (top + bottom) / 2 + 0.35 * size, text: labelText(options, branch) };
}

/** Подпись у правого выхода — над линией сразу за углом фигуры. */
export function rightLabel(
  options: LabelOptions,
  cornerX: number,
  lineY: number,
  branch: Branch = "no",
): Label {
  const size = labelSize(options);
  return { x: cornerX + 0.35 * size, y: lineY - 0.4 * size, text: labelText(options, branch) };
}
