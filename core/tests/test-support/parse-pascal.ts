import { readFile } from "node:fs/promises";
import { Language, Parser } from "web-tree-sitter";

let parserPromise: Promise<Parser> | undefined;

async function createParser(): Promise<Parser> {
  await Parser.init();
  const wasm = await readFile(
    new URL("../../grammars/pascal/tree-sitter-pascal.wasm", import.meta.url),
  );
  const parser = new Parser();
  parser.setLanguage(await Language.load(new Uint8Array(wasm)));
  return parser;
}

export async function parsePascal(code: string) {
  parserPromise ??= createParser();
  const parser = await parserPromise;
  const tree = parser.parse(code);
  if (!tree) throw new Error("tree-sitter не вернул дерево Pascal");
  return tree.rootNode;
}
