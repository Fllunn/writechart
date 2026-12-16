import type { Text } from "../../src/text.ts";

/** Текст блока одной строкой для сравнения в тестах: `x^{n + 1}`, `«a»`, перенос — ` | `. */
export function plainText(text: Text): string {
  return text
    .map((part) => {
      switch (part.kind) {
        case "text":
        case "math":
          return part.text;
        case "sup":
          return `^{${part.text}}`;
        case "sub":
          return `_{${part.text}}`;
        case "quoted":
          return `«${part.text}»`;
        case "break":
          return " | ";
      }
    })
    .join("");
}
