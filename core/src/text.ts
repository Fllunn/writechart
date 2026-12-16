/** Кусок текста блока. */
export type TextPart =
  | { readonly kind: "text"; readonly text: string }
  /** Надстрочный текст: показатель степени. */
  | { readonly kind: "sup"; readonly text: string }
  /** Нижний индекс: основание логарифма. */
  | { readonly kind: "sub"; readonly text: string }
  /** Знак формулы, который остаётся рядом с операндом при переносе. */
  | { readonly kind: "math"; readonly text: string }
  /** Строка из кода: рисуется в «ёлочках». */
  | { readonly kind: "quoted"; readonly text: string }
  /** Принудительный перенос строки. */
  | { readonly kind: "break" };

export type Text = readonly TextPart[];

/** Склеивает куски текста; соседние обычные куски сливаются в один. */
export function joinText(...pieces: readonly (Text | string)[]): Text {
  const parts: TextPart[] = [];
  for (const piece of pieces) {
    const pieceParts: Text = typeof piece === "string" ? [{ kind: "text", text: piece }] : piece;
    for (const part of pieceParts) {
      const last = parts.at(-1);
      if (part.kind === "text" && part.text === "") continue;
      if (part.kind === "text" && last?.kind === "text") {
        parts[parts.length - 1] = { kind: "text", text: last.text + part.text };
      } else {
        parts.push(part);
      }
    }
  }
  return parts;
}

/** Склеивает тексты через разделитель. */
export function joinWith(items: readonly Text[], separator: string): Text {
  return joinText(...items.flatMap((item, i) => (i === 0 ? [item] : [separator, item])));
}

/** Символы смены направления текста (U+202A–U+202E, U+2066–U+2069) → видимая метка `⟨U+202E⟩`. */
const directionMarks = new RegExp(String.raw`[\u202A-\u202E\u2066-\u2069]`, "g");

export function showDirectionMarks(text: string): string {
  return text.replace(
    directionMarks,
    (char) => `⟨U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase()}⟩`,
  );
}
