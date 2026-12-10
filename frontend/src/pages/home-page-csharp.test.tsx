import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type {
  FlowchartInit,
  FlowchartRequest,
  FlowchartWorkerRequest,
} from "@/features/flowchart/flowchart-protocol";
import { csharpSampleCode } from "@/features/flowchart/sample-code";
import { HomePage, showCommentsKey } from "./home-page";

/** Воркер, который запоминает запросы и сразу готов. */
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror = null;
  init: FlowchartInit | undefined;
  requests: FlowchartRequest[] = [];
  terminated = false;
  constructor() {
    FakeWorker.instances.push(this);
  }
  postMessage(request: FlowchartWorkerRequest) {
    if (request.type === "init") {
      this.init = request;
      return;
    }
    if (request.type === "build") this.requests.push(request);
  }
  terminate() {
    this.terminated = true;
  }
}

const worker = () => {
  const instance = FakeWorker.instances.at(-1);
  if (!instance) throw new Error("воркер не создан");
  return instance;
};
const ready = () => act(() => worker().onmessage?.({ data: { type: "ready" } }));
const sheet = (text: string) => ({
  svg: `<svg width="100mm" height="100mm" viewBox="0 0 100 100"><text>${text}</text></svg>`,
  width: 100,
  height: 100,
});
const reply = (sheets = [sheet("схема")]) =>
  act(() =>
    worker().onmessage?.({
      data: { type: "result", sheets, warnings: [], errors: [] },
    }),
  );
const checkbox = () =>
  screen.getByRole<HTMLInputElement>("checkbox", { name: "Показывать комментарии" });

beforeEach(() => {
  FakeWorker.instances = [];
  vi.stubGlobal("Worker", FakeWorker);
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

test("C# и Python сохраняют свои черновики и строят предпросмотр заново", () => {
  localStorage.setItem(showCommentsKey, "true");
  render(<HomePage />);
  const language = screen.getByRole("combobox", { name: "Язык" });
  const template = screen.getByRole("combobox", { name: "Загрузить шаблон" });
  const code = screen.getByRole("textbox", { name: "Код программы" });
  expect(language).toHaveValue("python");
  const pythonWorker = worker();
  expect(pythonWorker.init?.language).toBe("python");
  ready();
  reply();
  fireEvent.change(code, { target: { value: "x = 17" } });
  reply([sheet("Схема Python")]);
  expect(screen.getByText("Схема Python")).toBeVisible();

  fireEvent.change(language, { target: { value: "csharp" } });
  expect(pythonWorker.terminated).toBe(true);
  expect(worker().init?.language).toBe("csharp");
  expect(code).toHaveValue(csharpSampleCode);
  expect(checkbox()).toBeDisabled();
  expect(template).toBeDisabled();
  expect(template).toHaveAccessibleDescription(
    "Шаблоны и отображение комментариев недоступны для C#.",
  );
  expect(screen.queryByText("Схема Python")).not.toBeInTheDocument();

  act(() =>
    pythonWorker.onmessage?.({
      data: {
        type: "result",
        sheets: null,
        warnings: [],
        errors: [{ line: 1, message: "Ошибка Python" }],
      },
    }),
  );
  expect(screen.queryByText("Ошибка Python")).not.toBeInTheDocument();
  ready();
  expect(worker().requests.at(-1)).toEqual({
    type: "build",
    code: csharpSampleCode,
    comments: false,
    splitSheets: true,
  });
  reply();
  fireEvent.change(code, { target: { value: "int n = 23;" } });
  reply([sheet("Схема C#")]);
  expect(screen.getByText("Схема C#")).toBeVisible();

  fireEvent.change(language, { target: { value: "python" } });
  expect(code).toHaveValue("x = 17");
  expect(checkbox()).toBeEnabled();
  expect(checkbox()).toBeChecked();
  expect(screen.getByRole("combobox", { name: "Загрузить шаблон" })).toBeEnabled();
  expect(screen.queryByText("Схема C#")).not.toBeInTheDocument();
  fireEvent.change(language, { target: { value: "csharp" } });
  expect(code).toHaveValue("int n = 23;");
  expect(screen.queryByText("Схема C#")).not.toBeInTheDocument();
});
