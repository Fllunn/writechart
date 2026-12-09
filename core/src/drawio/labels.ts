import type { TextLine } from "../layout/symbols.ts";
import { escapeMarkup, rounded } from "./xml.ts";

/** Пользовательский текст экранируется для подписи до экранирования атрибута XML. */
export function richLabel(lines: readonly TextLine[], supScale: number): string {
  const sup = `<sup style="font-size:${rounded(supScale * 100)}%;line-height:0">`;
  return lines
    .map((line) =>
      line
        .map(({ kind, text }) =>
          kind === "sup" ? `${sup}${escapeMarkup(text)}</sup>` : escapeMarkup(text),
        )
        .join(""),
    )
    .join("<br>");
}
