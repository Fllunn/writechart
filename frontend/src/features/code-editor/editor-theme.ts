// Тёмная тема поля кода и цвета токенов — по образцу прототипа (editor.css, editor.tsx).
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

const ink = "#191e2c";
const errorBackground = "#4b2938";

/** Цвета токенов; классы из `tokenStyle.style([...])` стоят на элементах текста. */
export const tokenStyle = HighlightStyle.define([
  { tag: tags.comment, color: "#95a2bb", fontStyle: "italic" },
  { tag: tags.keyword, color: "#cba2ff", fontWeight: "600" },
  { tag: tags.operator, color: "#9ec5ff" },
  { tag: [tags.number, tags.bool], color: "#ffba82" },
  { tag: tags.string, color: "#9bdcb4" },
  { tag: [tags.typeName, tags.className], color: "#83d4ee" },
  {
    tag: [
      tags.function(tags.variableName),
      tags.standard(tags.variableName),
      tags.function(tags.propertyName),
    ],
    color: "#83c7ff",
  },
  { tag: [tags.paren, tags.brace, tags.squareBracket], color: "#d4dff4" },
]);

const theme = EditorView.theme(
  {
    "&": {
      height: "100%",
      background: ink,
      color: "#e5e9f4",
      fontSize: "var(--editor-font, 16px)",
    },
    "&.cm-focused": { outline: "2px solid #6285ff", outlineOffset: "-2px" },
    ".cm-scroller": {
      fontFamily: '"JetBrains Mono Variable", monospace',
      fontVariantLigatures: "none",
      lineHeight: "1.91",
      fontWeight: "440",
    },
    ".cm-content": { padding: "22px 0 50px", caretColor: "#cddcff" },
    ".cm-line": { padding: "0 22px 0 19px" },
    ".cm-gutters": { background: ink, border: "none", color: "#909bb0", cursor: "pointer" },
    ".cm-lineNumbers .cm-gutterElement": {
      minWidth: "52px",
      padding: "0 5px 0 14px",
      fontSize: "0.88em",
    },
    ".cm-activeLine, .cm-activeLineGutter": { background: "#27375d" },
    ".cm-activeLineGutter": {
      color: "#aecaff",
      fontWeight: "600",
      boxShadow: "inset 3px 0 #6285ff",
    },
    ".cm-line.cm-error-line": {
      background: errorBackground,
      textDecoration: "underline wavy #ff8088 1.3px",
      textUnderlineOffset: "0.28em",
    },
    ".cm-gutterElement.cm-error-line-number": {
      background: errorBackground,
      color: "#ffc1cf",
      fontWeight: "600",
    },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { background: "#40568f" },
    ".cm-cursor": { borderLeft: "2px solid #d0e0ff" },
    ".cm-matchingBracket": { background: "#75a7ff33", outline: "1px solid #91b6ff" },
  },
  { dark: true },
);

export const editorTheme = [theme, syntaxHighlighting(tokenStyle)];
