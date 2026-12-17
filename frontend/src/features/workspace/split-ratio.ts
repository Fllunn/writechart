// Доля ширины области кода: пределы, чтобы обе области были не уже 340 px.

export const minPaneWidth = 340;
export const resetRatio = 39;

/** Пределы в процентах для ширины `width` px. */
export function ratioLimits(width: number) {
  const min = Math.min(50, (minPaneWidth / width) * 100);
  return { min, max: 100 - min };
}

export const clampRatio = (ratio: number, width: number) => {
  const { min, max } = ratioLimits(width);
  return Math.max(min, Math.min(max, ratio));
};
