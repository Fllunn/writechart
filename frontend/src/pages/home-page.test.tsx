import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { FlowchartInit, FlowchartMessage } from "@/features/flowchart/flowchart-protocol";
import {
  cppSampleCode,
  pascalSampleCode,
  sampleCode,
  starterTemplates,
} from "@/features/flowchart/sample-code";
import { HomePage, showCommentsKey, splitSheetsKey } from "./home-page";

/** Воркер, который запоминает запросы и сразу готов. */
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror = null;
  requests: { code: string; comments: boolean; splitSheets: boolean }[] = [];
  init: FlowchartInit | undefined;
  terminated = false;
  constructor() {
    FakeWorker.instances.push(this);
  }
  postMessage(request: FlowchartMessage) {
    if (request.type === "init") {
      this.init = request;
      return;
    }
    this.requests.push(request);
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

test("переключение языка сохраняет оба черновика и сбрасывает прежний предпросмотр", () => {
  localStorage.setItem(showCommentsKey, "true");
  render(<HomePage />);
  const code = screen.getByRole("textbox", { name: "Код программы" });
  const language = screen.getByRole("combobox", { name: "Язык" });
  const python = worker();
  ready();
  reply();
  fireEvent.change(code, { target: { value: "x = 31" } });
  reply([sheet("схема Python")]);
  const oldReply = python.onmessage;

  fireEvent.change(language, { target: { value: "pascal" } });
  expect(python.terminated).toBe(true);
  expect(worker().init?.language).toBe("pascal");
  expect(code).toHaveValue(pascalSampleCode);
  expect(checkbox()).toBeEnabled();
  expect(screen.queryByRole("combobox", { name: "Загрузить шаблон" })).toBeNull();
  expect(checkbox()).toBeChecked();
  expect(screen.queryByText("схема Python")).toBeNull();
  act(() =>
    oldReply?.({
      data: { type: "result", sheets: [sheet("опоздавшая схема")], warnings: [], errors: [] },
    }),
  );
  expect(screen.queryByText("опоздавшая схема")).toBeNull();

  ready();
  expect(worker().requests.at(-1)?.comments).toBe(true);
  reply();
  const pascal = "begin writeln(17) end.";
  fireEvent.change(code, { target: { value: pascal } });
  reply([sheet("схема Pascal")]);
  act(() =>
    oldReply?.({
      data: { type: "result", sheets: [sheet("опоздавшая схема")], warnings: [], errors: [] },
    }),
  );
  expect(screen.getByText("схема Pascal")).toBeInTheDocument();

  fireEvent.change(language, { target: { value: "python" } });
  expect(code).toHaveValue("x = 31");
  expect(checkbox()).toBeChecked();
  expect(screen.queryByText("схема Pascal")).toBeNull();
  expect(worker().init?.language).toBe("python");

  fireEvent.change(language, { target: { value: "pascal" } });
  expect(code).toHaveValue(pascal);
  expect(screen.queryByText("схема Pascal")).toBeNull();
});

test("C++ строится в своём воркере со своим черновиком и общей галочкой комментариев", () => {
  localStorage.setItem(showCommentsKey, "true");
  render(<HomePage />);
  const code = screen.getByRole("textbox", { name: "Код программы" });
  const language = screen.getByRole("combobox", { name: "Язык" });
  ready();
  reply();

  fireEvent.change(language, { target: { value: "cpp" } });
  expect(worker().init?.language).toBe("cpp");
  expect(code).toHaveValue(cppSampleCode);
  expect(checkbox()).toBeChecked();
  expect(screen.queryByRole("combobox", { name: "Загрузить шаблон" })).toBeNull();
  ready();
  expect(worker().requests.at(-1)).toMatchObject({ code: cppSampleCode, comments: true });

  const cpp = "int main() { std::cout << 17; }";
  fireEvent.change(code, { target: { value: cpp } });
  fireEvent.change(language, { target: { value: "python" } });
  expect(code).toHaveValue(sampleCode);
  fireEvent.change(language, { target: { value: "cpp" } });
  expect(code).toHaveValue(cpp);
});

describe("шаблоны схем", () => {
  test("главная предлагает четыре шаблона и открывается со стартовым примером", () => {
    render(<HomePage />);

    const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Загрузить шаблон" });
    const options = Array.from(select.options)
      .filter((option) => !option.disabled)
      .map((option) => option.text);
    expect(options).toEqual(["Ветвление", "Цикл", "Поиск максимума", "Сортировка"]);
    expect(select).toHaveAccessibleDescription("Выбор шаблона заменит текущий код.");
    expect(screen.getByRole("textbox", { name: "Код программы" })).toHaveValue(sampleCode);
  });

  test("выбор заменяет текущий код и строит схему с текущими настройками", () => {
    localStorage.setItem(showCommentsKey, "true");
    localStorage.setItem(splitSheetsKey, "false");
    render(<HomePage />);
    ready();
    reply();

    const code = screen.getByRole("textbox", { name: "Код программы" });
    fireEvent.change(code, { target: { value: "x = 5" } });
    reply();

    const template = starterTemplates[0];
    const select = screen.getByRole("combobox", { name: "Загрузить шаблон" });
    fireEvent.change(select, { target: { value: template.id } });

    expect(code).toHaveValue(template.code);
    expect(worker().requests.at(-1)).toEqual({
      type: "build",
      code: template.code,
      comments: true,
      splitSheets: false,
    });
  });

  test("после правки можно повторно загрузить тот же шаблон", () => {
    render(<HomePage />);
    ready();
    reply();

    const template = starterTemplates[1];
    const select = screen.getByRole("combobox", { name: "Загрузить шаблон" });
    const code = screen.getByRole("textbox", { name: "Код программы" });
    fireEvent.change(select, { target: { value: template.id } });
    reply();

    fireEvent.change(code, { target: { value: template.code + "print(total * 2)\n" } });
    expect(code).toHaveValue(template.code + "print(total * 2)\n");
    reply();

    expect(select).toHaveValue("");
    fireEvent.change(select, { target: { value: template.id } });
    expect(code).toHaveValue(template.code);
    expect(worker().requests.at(-1)?.code).toBe(template.code);
  });
});

describe("галочка «Показывать комментарии»", () => {
  test("отключение комментариев в Pascal применяется и к Python", () => {
    localStorage.setItem(showCommentsKey, "true");
    render(<HomePage />);
    const language = screen.getByRole("combobox", { name: "Язык" });
    fireEvent.change(language, { target: { value: "pascal" } });
    ready();
    reply();
    fireEvent.click(checkbox());
    expect(checkbox()).not.toBeChecked();
    expect(worker().requests.at(-1)?.comments).toBe(false);
    fireEvent.change(language, { target: { value: "python" } });
    ready();
    expect(checkbox()).not.toBeChecked();
    expect(worker().requests.at(-1)?.comments).toBe(false);
  });

  test("при первом открытии снята, схема строится без комментариев", () => {
    render(<HomePage />);
    ready();
    expect(checkbox().checked).toBe(false);
    expect(worker().requests.at(-1)?.comments).toBe(false);
  });

  test("включение перестраивает схему с комментариями и запоминается", () => {
    render(<HomePage />);
    ready();
    reply();
    fireEvent.click(checkbox());
    expect(checkbox().checked).toBe(true);
    expect(worker().requests.at(-1)?.comments).toBe(true);
    expect(localStorage.getItem(showCommentsKey)).toBe("true");
  });

  test("при повторном открытии галочка восстанавливается", () => {
    localStorage.setItem(showCommentsKey, "true");
    render(<HomePage />);
    ready();
    expect(checkbox().checked).toBe(true);
    expect(worker().requests.at(-1)?.comments).toBe(true);
  });

  test("хранилище недоступно: страница открывается, галочка снята и переключается", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("запрещено", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("запрещено", "SecurityError");
    });
    render(<HomePage />);
    ready();
    reply();
    expect(checkbox().checked).toBe(false);
    fireEvent.click(checkbox());
    expect(checkbox().checked).toBe(true);
    expect(worker().requests.at(-1)?.comments).toBe(true);
  });
});

describe("галочка «Разбивать на листы»", () => {
  const split = () =>
    screen.getByRole<HTMLInputElement>("checkbox", { name: "Разбивать на листы" });

  test("при первом открытии поставлена, схема строится листами", () => {
    render(<HomePage />);
    ready();
    expect(split().checked).toBe(true);
    expect(worker().requests.at(-1)?.splitSheets).toBe(true);
  });

  test("снятие перестраивает схему одной картинкой и запоминается", () => {
    render(<HomePage />);
    ready();
    reply([sheet("первый"), sheet("второй")]);
    expect(screen.getByText("Лист 2")).toBeInTheDocument();
    fireEvent.click(split());
    expect(split().checked).toBe(false);
    expect(worker().requests.at(-1)?.splitSheets).toBe(false);
    expect(localStorage.getItem(splitSheetsKey)).toBe("false");
    reply([sheet("целиком")]);
    expect(screen.queryByText(/Лист d/)).toBeNull();
  });

  test("при повторном открытии снятая галочка восстанавливается", () => {
    localStorage.setItem(splitSheetsKey, "false");
    render(<HomePage />);
    ready();
    expect(split().checked).toBe(false);
    expect(worker().requests.at(-1)?.splitSheets).toBe(false);
  });

  test("хранилище недоступно: галочка поставлена и переключается", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("запрещено", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("запрещено", "SecurityError");
    });
    render(<HomePage />);
    ready();
    reply();
    expect(split().checked).toBe(true);
    fireEvent.click(split());
    expect(split().checked).toBe(false);
    expect(worker().requests.at(-1)?.splitSheets).toBe(false);
  });
});
