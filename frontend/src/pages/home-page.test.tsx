import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { sampleCode, starterTemplates } from "@/features/flowchart/sample-code";
import { HomePage, showCommentsKey, splitSheetsKey } from "./home-page";

/** Воркер, который запоминает запросы и сразу готов. */
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror = null;
  requests: { code: string; comments: boolean; splitSheets: boolean }[] = [];
  constructor() {
    FakeWorker.instances.push(this);
  }
  postMessage(request: { code: string; comments: boolean; splitSheets: boolean }) {
    this.requests.push(request);
  }
  terminate() {}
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
