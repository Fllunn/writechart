// Файлы, которые нужны построению в Node: wasm tree-sitter, грамматики, шрифты PNG.
// В dev и тестах они лежат в пакетах; сборка (`vite build`) копирует их в dist/render-assets.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { FlowchartLanguage } from "@writechart/core/flowchart";

export interface RenderAssets {
  readonly treeSitter: string;
  readonly grammars: Readonly<Record<FlowchartLanguage, string>>;
  readonly fonts: readonly string[];
}

/** Откуда берётся каждый файл в dev: модуль пакета или путь от этой папки. */
export const assetSources = {
  "web-tree-sitter.wasm": "web-tree-sitter/web-tree-sitter.wasm",
  "tree-sitter-python.wasm": "tree-sitter-python/tree-sitter-python.wasm",
  "tree-sitter-cpp.wasm": "tree-sitter-cpp/tree-sitter-cpp.wasm",
  "tree-sitter-pascal.wasm": "@writechart/core/pascal-grammar.wasm",
  "tree-sitter-c_sharp.wasm": "@writechart/core/csharp-grammar.wasm",
} as const;

export const fontFiles = [
  "tinos-latin-400.ttf",
  "tinos-latin-ext-400.ttf",
  "tinos-cyrillic-400.ttf",
  "tinos-cyrillic-ext-400.ttf",
  "tinos-greek-400.ttf",
  "noto-sans-math-400.ttf",
] as const;

type AssetName = keyof typeof assetSources;

/**
 * Пути файлов. `base` — URL модуля: в сборке это `dist/*.js`, и файлы рядом в `render-assets/`;
 * иначе — исходник `.ts`, и файлы берутся из пакетов.
 */
export function renderAssets(base: string = import.meta.url): RenderAssets {
  const bundled = base.endsWith(".js");
  const require = createRequire(base);
  const dir = "render-assets/";
  const asset = (name: AssetName) =>
    bundled ? fileURLToPath(new URL(dir + name, base)) : require.resolve(assetSources[name]);
  const fontDir = bundled ? dir + "fonts/" : "./fonts/";
  return {
    treeSitter: asset("web-tree-sitter.wasm"),
    grammars: {
      python: asset("tree-sitter-python.wasm"),
      cpp: asset("tree-sitter-cpp.wasm"),
      pascal: asset("tree-sitter-pascal.wasm"),
      csharp: asset("tree-sitter-c_sharp.wasm"),
    },
    fonts: fontFiles.map((name) => fileURLToPath(new URL(fontDir + name, base))),
  };
}
