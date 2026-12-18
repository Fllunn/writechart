import type {
  DrawioRequest,
  DrawioResponse,
  FlowchartBuildResponse,
  FlowchartInit,
  FlowchartLanguage,
  FlowchartRequest,
  FlowchartResponse,
} from "./flowchart-protocol";

/** Сколько ждать построение схемы или ответ экспорта. */
export const flowchartTimeoutMs = 2000;
export const timeoutMessage = "Построение схемы заняло слишком много времени.";

interface ReadyDrawing {
  readonly request: FlowchartRequest;
  readonly revision: number;
}

type Outcome =
  | {
      readonly kind: "result";
      readonly preview: FlowchartBuildResponse;
      readonly request: FlowchartRequest;
      readonly splitSheets: boolean;
      readonly drawing: ReadyDrawing | null;
    }
  | {
      readonly kind: "failure";
      readonly message: string;
      readonly request: FlowchartRequest | null;
    }
  | { readonly kind: "export-restarting" };

interface PendingDrawio extends DrawioRequest {
  readonly timer: ReturnType<typeof setTimeout>;
  resolve(xml: string | null): void;
  reject(error: Error): void;
}

/** При занятом воркере хранит только последнюю правку, а экспорт привязывает к принятому результату. */
export class FlowchartClient {
  #worker: Worker | undefined;
  #ready = false;
  #loadError?: string;
  #building: FlowchartRequest | null = null;
  #pending: FlowchartRequest | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #drawing: ReadyDrawing | null = null;
  #drawio: PendingDrawio | undefined;
  #nextExportId = 0;
  readonly #language: FlowchartLanguage;
  readonly #onOutcome: (outcome: Outcome) => void;

  constructor(language: FlowchartLanguage, onOutcome: (outcome: Outcome) => void) {
    this.#language = language;
    this.#onOutcome = onOutcome;
    this.#start();
  }

  request(request: FlowchartRequest): void {
    this.invalidateDrawio();
    if (this.#loadError) {
      this.#onOutcome({ kind: "failure", message: this.#loadError, request });
      return;
    }
    this.#pending = request;
    this.#flush();
  }

  invalidateDrawio(): void {
    this.#drawing = null;
    this.#takeExport()?.resolve(null);
  }

  exportDrawio(drawing: ReadyDrawing): Promise<string | null> {
    const worker = this.#worker;
    if (!worker || this.#drawing !== drawing || this.#drawio) return Promise.resolve(null);

    this.#nextExportId += 1;
    const message = {
      type: "export-drawio",
      revision: drawing.revision,
      id: this.#nextExportId,
    } satisfies DrawioRequest;
    const { promise, resolve, reject } = Promise.withResolvers<string | null>();
    const timer = setTimeout(() => this.#recoverExport(), flowchartTimeoutMs);
    this.#drawio = { ...message, timer, resolve, reject };
    try {
      worker.postMessage(message);
    } catch {
      this.#failExport();
    }
    return promise;
  }

  dispose(): void {
    clearTimeout(this.#timer);
    this.invalidateDrawio();
    if (this.#worker) {
      this.#worker.onmessage = null;
      this.#worker.onerror = null;
      this.#worker.terminate();
    }
    this.#worker = undefined;
  }

  #start(): void {
    const worker = new Worker(new URL("./flowchart.worker.ts", import.meta.url), {
      type: "module",
    });
    this.#worker = worker;
    this.#ready = false;
    this.#loadError = "";
    this.#building = null;
    worker.onmessage = (event: MessageEvent<FlowchartResponse>) => {
      if (this.#worker === worker) this.#receive(event.data);
    };
    worker.onerror = () => {
      if (this.#worker !== worker) return;
      if (this.#drawio) {
        this.#recoverExport();
        return;
      }
      this.#drawing = null;
      if (!this.#ready) this.#loadError = "Не удалось запустить построение схемы";
      this.#onOutcome({
        kind: "failure",
        request: this.#pending ?? this.#building,
        message: "Не удалось запустить построение схемы",
      });
    };
    worker.postMessage({ type: "init", language: this.#language } satisfies FlowchartInit);
  }

  #receive(response: FlowchartResponse): void {
    switch (response.type) {
      case "ready":
        this.#ready = true;
        this.#flush();
        break;
      case "failed":
        this.#loadError = `Не удалось загрузить разбор кода: ${response.message}`;
        this.#onOutcome({
          kind: "failure",
          request: this.#pending,
          message: this.#loadError,
        });
        break;
      case "result":
        this.#receiveBuild(response);
        break;
      case "drawio":
        this.#receiveDrawio(response);
        break;
    }
  }

  #receiveBuild(response: FlowchartBuildResponse): void {
    const request = this.#building;
    if (request === null) return;
    clearTimeout(this.#timer);
    this.#building = null;
    const { revision, sheets } = response;
    const drawing =
      revision !== undefined && sheets !== null && this.#pending === null
        ? { request, revision }
        : null;
    this.#drawing = drawing;
    this.#onOutcome({
      kind: "result",
      preview: response,
      request,
      splitSheets: request.splitSheets,
      drawing,
    });
    this.#flush();
  }

  #receiveDrawio(response: DrawioResponse): void {
    if (this.#drawio?.id !== response.id || this.#drawio.revision !== response.revision) return;
    if (response.xml === null) {
      this.#failExport();
      return;
    }
    this.#takeExport()?.resolve(response.xml);
  }

  #takeExport(): PendingDrawio | undefined {
    const pending = this.#drawio;
    this.#drawio = undefined;
    if (pending) clearTimeout(pending.timer);
    return pending;
  }

  #failExport(): void {
    this.#takeExport()?.reject(new Error("Не удалось подготовить .drawio"));
  }

  #recoverExport(): void {
    const request = this.#drawing?.request ?? null;
    this.#failExport();
    this.dispose();
    this.#pending = request;
    this.#onOutcome({ kind: "export-restarting" });
    this.#start();
  }

  #flush(): void {
    if (!this.#worker || !this.#ready || this.#building !== null || this.#pending === null) return;
    const request = this.#pending;
    this.#pending = null;
    this.#building = request;
    this.#worker.postMessage(request);
    this.#timer = setTimeout(() => this.#timeout(), flowchartTimeoutMs);
  }

  #timeout(): void {
    const request = this.#building;
    this.dispose();
    this.#onOutcome({ kind: "failure", message: timeoutMessage, request });
    // Новый воркер возьмёт код, набранный после зависшего.
    this.#start();
  }
}
