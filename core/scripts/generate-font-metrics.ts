// Генерирует src/layout/fonts/tinos.ts — ширины букв Tinos 400 (латиница и кириллица).
// Запуск из core/: node scripts/generate-font-metrics.ts
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { mathGlyphs } from "../src/layout/fonts/font-metrics.ts";

const require = createRequire(import.meta.url);
// opentype.js 2.0 для Node — CommonJS-сборка без типов: берём require, типы — opentype.d.ts.
const opentype = require("opentype.js") as typeof import("opentype.js");
const subsets = ["latin", "cyrillic"];

// Знаков нет ни в одном наборе @fontsource/tinos, браузер рисует их запасным шрифтом.
// Ширины замерены в Chromium (canvas measureText, 22.11.2026), в единицах em = 2048.
// Замер со стеком SVG `Tinos, "Times New Roman", serif`: ≤ ≥ ≠ — как у Times New Roman.
const fallback: Record<string, number> = {
  "≠": 1124,
  "≤": 1124,
  "≥": 1124,
  "⟨": 736,
  "⟩": 736,
};

const advances = new Map<number, number>();
let unitsPerEm = 0;

async function loadFont(resource: string) {
  const path = require.resolve(resource);
  const file = await readFile(path);
  return opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
}

for (const subset of subsets) {
  const font = await loadFont(`@fontsource/tinos/files/tinos-${subset}-400-normal.woff`);
  unitsPerEm = font.unitsPerEm;
  for (const [code, glyphIndex] of Object.entries(font.tables.cmap.glyphIndexMap)) {
    const advance = font.glyphs.get(glyphIndex).advanceWidth;
    if (advance !== undefined && advance > 0) advances.set(Number(code), advance);
  }
}

const math = await loadFont(
  "@fontsource/noto-sans-math/files/noto-sans-math-latin-400-normal.woff",
);
for (const glyph of mathGlyphs) {
  const code = glyph.codePointAt(0);
  const index = code === undefined ? undefined : math.tables.cmap.glyphIndexMap[code];
  if (!code || !index) throw new Error(`У Noto Sans Math нет знака ${glyph}`);
  const advance = math.glyphs.get(index).advanceWidth;
  if (!advance) throw new Error(`У знака ${glyph} нет ширины`);
  advances.set(code, Math.round((advance * unitsPerEm) / math.unitsPerEm));
}

for (const [char, advance] of Object.entries(fallback)) {
  const code = char.codePointAt(0);
  if (code !== undefined && !advances.has(code)) advances.set(code, advance);
}

// Символы управления (кроме пробела) не рисуются — в таблицу не берём.
const entries = [...advances]
  .filter(([code]) => code >= 0x20 && !(code >= 0x7f && code < 0xa0))
  .sort(([a], [b]) => a - b)
  .map(([code, advance]) => `    ${JSON.stringify(String.fromCodePoint(code))}: ${advance},`);

// Ширина по умолчанию — ширина цифры: средняя буква Tinos.
const defaultAdvance = advances.get("0".codePointAt(0) ?? 0) ?? unitsPerEm / 2;

const source = `// Сгенерировано scripts/generate-font-metrics.ts из Tinos и Noto Sans Math. Не править руками.
import type { FontMetrics } from "./font-metrics.ts";

export const tinos: FontMetrics = {
  family: "Tinos",
  unitsPerEm: ${unitsPerEm},
  defaultAdvance: ${defaultAdvance},
  advances: {
${entries.join("\n")}
  },
};
`;

await writeFile(new URL("../src/layout/fonts/tinos.ts", import.meta.url), source);
console.log(`src/layout/fonts/tinos.ts: ${entries.length} символов`);
