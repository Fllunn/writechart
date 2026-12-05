// Метки соединителей: заглавные кириллические буквы без Ё З Й О Ч Ъ Ы Ь, затем с номером (design, решение 8).

export const connectorLetters = "АБВГДЕЖИКЛМНПРСТУФХЦШЩЭЮЯ";

/** Метка пары с номером `index` (с 0): А … Я, А1 … Я1, А2 … */
export function connectorLabel(index: number): string {
  const letter = connectorLetters[index % connectorLetters.length] ?? "";
  const round = Math.floor(index / connectorLetters.length);
  return round === 0 ? letter : `${letter}${round}`;
}
