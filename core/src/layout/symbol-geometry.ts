export type SymbolKind =
  | "terminator"
  | "process"
  | "data"
  | "decision"
  | "preparation"
  | "predefined";
type BlockKind = Exclude<SymbolKind, "decision">;

/** Правила размеров символов, мм. Все задаются от кегля (`symbolRules`). */
export interface SymbolRules {
  /** Наименьшая ширина процесса, данных и терминатора. */
  readonly minWidth: number;
  /** Строка длиннее — переносится. */
  readonly maxLineWidth: number;
  /** То же внутри ромба. */
  readonly decisionMaxLineWidth: number;
  /** Наименьшая высота процесса, данных и терминатора. */
  readonly blockMinHeight: number;
  /** Наименьшая высота ромба. */
  readonly decisionMinHeight: number;
  /** Поле между текстом и краем внутренней области по горизонтали и по вертикали. */
  readonly paddingX: number;
  readonly paddingY: number;
}

/** Правила по замеру схем человека (design, решения 19 и 20), кегль `k` мм. */
export function symbolRules(k: number): SymbolRules {
  return {
    minWidth: 10.3 * k,
    maxLineWidth: 20 * k,
    decisionMaxLineWidth: 10 * k,
    blockMinHeight: (40 / 12) * k,
    decisionMinHeight: 5 * k,
    paddingX: 1.15 * k,
    paddingY: 0.45 * k,
  };
}

const dataSkewRatio = 0.23;
const processToDataWidthRatio = 1 - dataSkewRatio;
const decisionRatio = 1.86;

/** Скос параллелограмма «Данные» по горизонтали. */
export const dataSkew = (width: number) => dataSkewRatio * width;

/** Ширина прямоугольника между серединами наклонных сторон параллелограмма. */
export const processWidthOnDataAxis = (dataWidth: number) => dataWidth * processToDataWidthRatio;

export function columnWidths(dataWidth: number, blockWidth: number, hasData: boolean) {
  if (!hasData) return { processAndTerminator: blockWidth, data: blockWidth };
  const width = Math.max(dataWidth, blockWidth / processToDataWidthRatio);
  return { processAndTerminator: processWidthOnDataAxis(width), data: width };
}

export const decisionWidth = (height: number) => decisionRatio * height;

/** Скос шестиугольника «Подготовка» и отступ линий предопределённого процесса. */
export const preparationSkew = (height: number) => height / 2;
export const predefinedInset = (height: number) => height / 5;

/** Боковое поле ромба (design, решение 22), мм. */
export const decisionPaddingX = (fontSize: number) => 0.35 * fontSize;

/** Текст ромба — во вписанном прямоугольнике, занимающем половину ширины и высоты. */
export function decisionHeightForText(textWidth: number, textHeight: number, minHeight: number) {
  return Math.max(minHeight, (2 * textWidth) / decisionRatio, 2 * textHeight);
}

export function minBlockWidth(kind: BlockKind, height: number, rules: SymbolRules): number {
  return kind === "terminator" || kind === "preparation"
    ? Math.max(rules.minWidth, height)
    : rules.minWidth;
}

export function blockWidthForText(kind: BlockKind, textWidth: number, height: number): number {
  switch (kind) {
    case "process":
      return textWidth;
    case "data":
      return textWidth / (1 - 2 * dataSkewRatio);
    case "terminator":
      return textWidth + height / 2;
    case "preparation":
      return textWidth + 2 * preparationSkew(height);
    case "predefined":
      return textWidth + 2 * predefinedInset(height);
  }
}

/** Внутренняя область символа, куда помещается текст (без полей). */
export function innerArea(
  kind: SymbolKind,
  width: number,
  height: number,
): { width: number; height: number } {
  switch (kind) {
    case "process":
      return { width, height };
    case "data":
      return { width: width - 2 * dataSkew(width), height };
    case "decision":
      return { width: width / 2, height: height / 2 };
    case "terminator":
      return { width: width - height / 2, height };
    case "preparation":
      return { width: width - 2 * preparationSkew(height), height };
    case "predefined":
      return { width: width - 2 * predefinedInset(height), height };
  }
}
