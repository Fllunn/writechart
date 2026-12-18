// Разбор кода tree-sitter в Node: один парсер на язык, грамматики грузятся один раз на поток.
import { readFile } from "node:fs/promises";
import type { FlowchartLanguage, SyntaxNode } from "@writechart/core/flowchart";
import { Language, Parser } from "web-tree-sitter";
import type { RenderAssets } from "./assets.ts";

export interface Parsers {
  /** Разбирает код и передаёт корень в `read`; дерево освобождается после. `undefined` — сбой разбора. */
  withTree<T>(
    language: FlowchartLanguage,
    code: string,
    read: (root: SyntaxNode) => T,
  ): T | undefined;
}

const languages = ["python", "pascal", "cpp", "csharp"] as const satisfies FlowchartLanguage[];

export async function createParsers(assets: RenderAssets): Promise<Parsers> {
  // wasm лежит в пакете или в dist, а не там, где его ищет загрузчик по умолчанию.
  await Parser.init({ locateFile: () => assets.treeSitter });
  const entries = await Promise.all(
    languages.map(async (language) => {
      const wasm = await readFile(assets.grammars[language]);
      const parser = new Parser();
      parser.setLanguage(await Language.load(new Uint8Array(wasm)));
      return [language, parser] as const;
    }),
  );
  const parsers = new Map<FlowchartLanguage, Parser>(entries);
  return {
    withTree(language, code, read) {
      const tree = parsers.get(language)?.parse(code);
      if (!tree) return undefined;
      try {
        return read(tree.rootNode);
      } finally {
        tree.delete();
      }
    },
  };
}
