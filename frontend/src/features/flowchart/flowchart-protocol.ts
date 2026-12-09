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

export interface DrawioRequest {
  readonly type: "export-drawio";
  readonly revision: number;
  readonly id: number;
}

export interface DrawioResponse {
  readonly type: "drawio";
  readonly revision: number;
  readonly id: number;
  readonly xml: string | null;
}

export type FlowchartWorkerRequest = FlowchartMessage | DrawioRequest;

export type FlowchartBuildResponse = {
  readonly type: "result";
  /** Номер подготовленного чертежа для экспорта. */
  readonly revision?: number;
} & FlowchartResult;

export type FlowchartResponse =
  /** Парсер и грамматика загружены, можно слать код. */
  | { readonly type: "ready" }
  /** wasm не загрузился. */
  | { readonly type: "failed"; readonly message: string }
  | FlowchartBuildResponse
  | DrawioResponse;
