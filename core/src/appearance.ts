/** Настройки оформления, общие для предпросмотра и экспорта. */
export interface FlowchartAppearance {
  /** Стрелки вверх и влево по ГОСТ или на всех ненулевых отрезках. */
  readonly arrows?: "gost" | "all";
  /** Видимые подписи выходов: «да»/«нет», «Да»/«Нет» или «+»/«−». */
  readonly branchLabels?: "lowercase" | "capitalized" | "signs";
  readonly startLabel?: string;
  readonly endLabel?: string;
}
