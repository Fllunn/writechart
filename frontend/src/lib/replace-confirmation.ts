/**
 * Нужно ли спросить «Заменить текущий код?» перед заменой текста (design, решение 3):
 * текст не пустой и отличается от `base` (текст последней загрузки) и от нового текста.
 */
export const needsConfirmation = (text: string, base: string, replacement: string) =>
  text.trim() !== "" && text !== base && text !== replacement;
