// Воркер схемы: разбор tree-sitter и ядро вне главного потока. Код не уходит из браузера.
import { checkCodeLength, flowchart } from "@writechart/core/flowchart";
import pascalWasmUrl from "@writechart/core/pascal-grammar.wasm?url";
import pythonWasmUrl from "tree-sitter-python/tree-sitter-python.wasm?url";
import { Language, Parser } from "web-tree-sitter";
import treeSitterWasmUrl from "web-tree-sitter/web-tree-sitter.wasm?url";
import type {
  FlowchartLanguage,
  FlowchartMessage,
  FlowchartRequest,
  FlowchartResponse,
} from "./flowchart-protocol";

interface WorkerScope {
  onmessage: ((event: MessageEvent<FlowchartMessage>) => void) | null;
  postMessage(message: FlowchartResponse): void;
}

const scope = globalThis as unknown as WorkerScope;

async function createParser(language: FlowchartLanguage): Promise<Parser> {
  // wasm лежит рядом со сборкой (`?url`), а не там, где его ищет загрузчик по умолчанию.
  await Parser.init({ locateFile: () => treeSitterWasmUrl });
  const parser = new Parser();
  parser.setLanguage(await Language.load(language === "pascal" ? pascalWasmUrl : pythonWasmUrl));
  return parser;
}

function build(parser: Parser, language: FlowchartLanguage, request: FlowchartRequest): void {
  const { code, comments, splitSheets } = request;
  const tooLong = checkCodeLength(code);
  if (tooLong) {
    scope.postMessage({
      type: "result",
      sheets: null,
      warnings: [],
      errors: [{ message: tooLong }],
    });
    return;
  }
  const tree = parser.parse(code);
  if (!tree) {
    scope.postMessage({
      type: "result",
      sheets: null,
      warnings: [],
      errors: [{ message: "Ошибка в коде" }],
    });
    return;
  }
  try {
    scope.postMessage({
      type: "result",
      ...flowchart(tree.rootNode, { language, comments, splitSheets }),
    });
  } finally {
    tree.delete();
  }
}

scope.onmessage = ({ data }) => {
  if (data.type !== "init") return;
  const { language } = data;
  void createParser(language).then(
    (parser) => {
      scope.onmessage = ({ data: request }) => {
        if (request.type === "build") build(parser, language, request);
      };
      scope.postMessage({ type: "ready" });
    },
    (error: unknown) =>
      scope.postMessage({
        type: "failed",
        message: error instanceof Error ? error.message : String(error),
      }),
  );
};
