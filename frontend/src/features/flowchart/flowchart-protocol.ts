// Сообщения между страницей и воркером схемы.
import type { FlowchartOptions, FlowchartResult } from "@writechart/core/flowchart";

export type FlowchartLanguage = NonNullable<FlowchartOptions["language"]>;

export interface FlowchartInit {
  readonly type: "init";
  readonly language: FlowchartLanguage;
}

export interface FlowchartRequest {
  readonly type: "build";
  readonly code: string;
  /** Рисовать комментарии `#` из кода. */
  readonly comments: boolean;
  /** Разбивать схему на листы для отчёта. */
  readonly splitSheets: boolean;
}

export type FlowchartMessage = FlowchartInit | FlowchartRequest;

export type FlowchartResponse =
  /** Парсер и грамматика загружены, можно слать код. */
  | { readonly type: "ready" }
  /** wasm не загрузился. */
  | { readonly type: "failed"; readonly message: string }
  | ({ readonly type: "result" } & FlowchartResult);
