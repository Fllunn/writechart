// Проверка набора листов: пары соединителей, рамка страницы отчёта, шрифт и общий масштаб (design, решение 9).
import { fontText, frameOf, reportFont, type Sheet } from "../sheets/sheets.ts";

export type SheetRule = "connector-pairs" | "sheet-fits" | "sheet-font" | "common-scale";

export interface SheetViolation {
  readonly rule: SheetRule;
  /** Лист (`sheet N`, с 1) или метка соединителя. */
  readonly target: string;
  readonly message: string;
}

/** Допуск сравнений размеров, мм. */
const epsilon = 0.001;

/** Нарушения правил листов; пустой список — листы по правилам. */
export function checkSheets(sheets: readonly Sheet[]): SheetViolation[] {
  const violations: SheetViolation[] = [];
  const add = (rule: SheetRule, target: string, message: string) =>
    violations.push({ rule, target, message });

  const pairs = new Map<string, { out: number; in: number }>();
  for (const sheet of sheets) {
    for (const connector of sheet.drawing.connectors) {
      const pair = pairs.get(connector.label) ?? { out: 0, in: 0 };
      pair[connector.role] += 1;
      pairs.set(connector.label, pair);
    }
  }
  for (const [label, pair] of pairs) {
    if (pair.out !== 1 || pair.in !== 1)
      add(
        "connector-pairs",
        label,
        `Метка «${label}»: выходных ${pair.out}, входных ${pair.in}, нужно по одному`,
      );
  }

  const common = sheets.find((sheet) => !sheet.own)?.scale;
  sheets.forEach((sheet, index) => {
    const name = `sheet ${index + 1}`;
    const frame = frameOf(sheet.orientation);
    const width = sheet.drawing.width * sheet.scale;
    const height = sheet.drawing.height * sheet.scale;
    if (
      width > frame.width + epsilon ||
      height > frame.height + epsilon ||
      sheet.scale > 1 + epsilon
    )
      add(
        "sheet-fits",
        name,
        `Лист ${width.toFixed(1)} × ${height.toFixed(1)} мм не помещается в ${frame.width} × ${frame.height} мм`,
      );
    const font = sheet.drawing.style.size * sheet.scale;
    if (sheet.own) {
      // Свой масштаб — только у куска, который не помещается в лист при наименьшем шрифте.
      if (font >= reportFont.min - epsilon)
        add(
          "common-scale",
          name,
          `Свой масштаб у листа, который помещается при шрифте ${fontText(reportFont.min)}`,
        );
      return;
    }
    if (font < reportFont.min - epsilon)
      add(
        "sheet-font",
        name,
        `Шрифт в отчёте ${font.toFixed(2)} мм, нужно не меньше ${fontText(reportFont.min)}`,
      );
    if (common !== undefined && Math.abs(sheet.scale - common) > epsilon / 1000)
      add("common-scale", name, `Масштаб ${sheet.scale}, у остальных листов ${common}`);
  });
  return violations;
}
