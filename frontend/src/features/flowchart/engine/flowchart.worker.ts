// Воркер схемы: разбор tree-sitter и ядро вне главного потока. Код не уходит из браузера.
import csharpWasmUrl from "@writechart/core/csharp-grammar.wasm?url";
import { renderDrawio } from "@writechart/core/drawio";
import {
  checkCodeLength,
  prepareFlowchart,
  renderFlowchart,
  type PreparedFlowchart,
} from "@writechart/core/flowchart";
import pascalWasmUrl from "@writechart/core/pascal-grammar.wasm?url";
import cppWasmUrl from "tree-sitter-cpp/tree-sitter-cpp.wasm?url";
import pythonWasmUrl from "tree-sitter-python/tree-sitter-python.wasm?url";
import { Language, Parser } from "web-tree-sitter";
import treeSitterWasmUrl from "web-tree-sitter/web-tree-sitter.wasm?url";
import type {
  FlowchartLanguage,
  DrawioRequest,
  FlowchartRequest,
  FlowchartResponse,
  FlowchartWorkerRequest,
} from "./flowchart-protocol";
import { collectSourceBlocks } from "./flowchart-source";

interface WorkerScope {
  onmessage: ((event: MessageEvent<FlowchartWorkerRequest>) => void) | null;
  postMessage(message: FlowchartResponse): void;
}

const scope = globalThis as unknown as WorkerScope;

/** Грамматика каждого языка редактора. */
const grammarUrls = {
  python: pythonWasmUrl,
  pascal: pascalWasmUrl,
  cpp: cppWasmUrl,
  csharp: csharpWasmUrl,
} satisfies Record<FlowchartLanguage, string>;

async function createParser(language: FlowchartLanguage): Promise<Parser> {
  // wasm лежит рядом со сборкой (`?url`), а не там, где его ищет загрузчик по умолчанию.
  await Parser.init({ locateFile: () => treeSitterWasmUrl });
  const parser = new Parser();
  parser.setLanguage(await Language.load(grammarUrls[language]));
  return parser;
}

function preparePreview(
  parser: Parser,
  language: FlowchartLanguage,
  request: FlowchartRequest,
): PreparedFlowchart {
  const { code, comments, splitSheets, appearance } = request;
  const tooLong = checkCodeLength(code);
  if (tooLong) {
    return { pages: null, warnings: [], errors: [{ message: tooLong }] };
  }
  const tree = parser.parse(code);
  if (!tree) {
    return { pages: null, warnings: [], errors: [{ message: "Ошибка в коде" }] };
  }
  try {
    return prepareFlowchart(tree.rootNode, { language, comments, splitSheets, appearance });
  } finally {
    tree.delete();
  }
}

function postDrawio({ revision, id }: DrawioRequest, pages: PreparedFlowchart["pages"]): void {
  let xml = null;
  if (pages !== null) {
    try {
      xml = renderDrawio(pages);
    } catch {
      // Ошибка скачивания не меняет результат построения.
    }
  }
  scope.postMessage({ type: "drawio", revision, id, xml });
}

function serve(parser: Parser, language: FlowchartLanguage): void {
  let revision = 0;
  let pages: PreparedFlowchart["pages"] = null;
  scope.onmessage = ({ data }) => {
    if (data.type === "build") {
      const prepared = preparePreview(parser, language, data);
      revision += 1;
      pages = prepared.pages;
      scope.postMessage({
        type: "result",
        ...renderFlowchart(prepared),
        ...(pages === null ? {} : { revision, sourceBlocks: collectSourceBlocks(pages) }),
      });
    } else if (data.type === "export-drawio") {
      postDrawio(data, data.revision === revision ? pages : null);
    }
  };
}

scope.onmessage = ({ data }) => {
  if (data.type !== "init") return;
  const { language } = data;
  void createParser(language).then(
    (parser) => {
      serve(parser, language);
      scope.postMessage({ type: "ready" });
    },
    (error: unknown) =>
      scope.postMessage({
        type: "failed",
        message: error instanceof Error ? error.message : String(error),
      }),
  );
};
