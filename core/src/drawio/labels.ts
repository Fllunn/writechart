import { labelLineHeight, type TextLine, type TextStyle } from "../layout/symbols.ts";
import { escapeMarkup, rounded } from "./xml.ts";

/** Пользовательский текст экранируется для подписи до экранирования атрибута XML. */
export function richLabel(lines: readonly TextLine[], style: TextStyle): string {
  const indexStyle = `font-size:${rounded(style.supScale * 100)}%;line-height:0`;
  const html = lines
    .map((line) =>
      line
        .map(({ kind, text }) =>
          kind === "text"
            ? escapeMarkup(text)
            : `<${kind} style="${indexStyle}">${escapeMarkup(text)}</${kind}>`,
        )
        .join(""),
    )
    .join("<br>");
  const height = labelLineHeight(lines, style);
  return height === style.lineHeight
    ? html
    : `<div style="line-height:${rounded((100 * height) / style.size)}%">${html}</div>`;
}
