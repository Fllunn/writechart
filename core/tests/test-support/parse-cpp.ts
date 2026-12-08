import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { Language, Parser } from "web-tree-sitter";

const require = createRequire(import.meta.url);
let parserPromise: Promise<Parser> | undefined;

async function createParser(): Promise<Parser> {
  await Parser.init();
  const wasm = await readFile(require.resolve("tree-sitter-cpp/tree-sitter-cpp.wasm"));
  const parser = new Parser();
  parser.setLanguage(await Language.load(new Uint8Array(wasm)));
  return parser;
}

export async function parseCpp(code: string) {
  parserPromise ??= createParser();
  const parser = await parserPromise;
  const tree = parser.parse(code);
  if (!tree) throw new Error("tree-sitter не вернул дерево");
  return tree.rootNode;
}
