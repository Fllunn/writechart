import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { sampleCode, starterTemplates } from "@writechart/core/sample-code";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { HomePage } from "@/pages/home-page/home-page";
import {
  codeField,
  editorText,
  editorView,
  select,
  setEditorText,
} from "../../support/code-editor";
import {
  lastWorker,
  replyReady,
  replyResult,
  stubWorker,
  textSheet,
} from "../../support/fake-worker";
import { chooseExample } from "../../support/home-page";
import { fakeMatchMedia } from "../../support/match-media";
import { clearStorageAroundTests } from "../../support/memory-storage";

clearStorageAroundTests();

let media: ReturnType<typeof fakeMatchMedia>;
beforeEach(() => {
  stubWorker();
  media = fakeMatchMedia();
});

afterEach(() => {
  media.restore();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const blocksSvg =
  '<svg viewBox="0 0 100 100"><g data-block-id="a"><text>x</text></g><g data-block-id="b"><text>y</text></g></svg>';

function replyBlocks() {
  lastWorker().reply({
    type: "result",
    sheets: [{ svg: blocksSvg, width: 100, height: 100 }],
    sourceBlocks: [
      { id: "a", sheet: 0, startLine: 1, endLine: 1 },
      { id: "b", sheet: 0, startLine: 2, endLine: 3 },
    ],
    warnings: [],
    errors: [],
  } as never);
}

const replyError = (sheets: null = null) =>
  lastWorker().reply({
    type: "result",
    sheets,
    warnings: [],
    errors: [{ line: 2, message: "Строка 2: нет двоеточия" }],
  });

function selectedText() {
  const { state } = editorView();
  return state.sliceDoc(state.selection.main.from, state.selection.main.to);
}

test("при открытии блок не выделен", () => {
  render(<HomePage />);
  replyReady();
  replyBlocks();
  expect(document.querySelector("[data-source-selected]")).toBeNull();
});

test("щелчок по пустому месту холста снимает выделение, курсор не меняется", () => {
  render(<HomePage />);
  replyReady();
  replyResult();
  setEditorText("x = 1\ny = 2\nz = 3");
  replyBlocks();
  select(0);
  expect(screen.getByRole("button", { name: "Строка 1: x" })).toHaveAttribute(
    "data-source-selected",
  );
  fireEvent.click(screen.getByRole("region", { name: "Область просмотра схемы" }));
  expect(document.querySelector("[data-source-selected]")).toBeNull();
  expect(editorView().state.selection.main.head).toBe(0);
});

test("ошибка: прежняя схема с плашкой, сообщения под кодом, «К ошибке» ставит курсор", () => {
  render(<HomePage />);
  replyReady();
  replyResult();
  setEditorText("while x\n    y = 1\n");
  replyResult([textSheet("прежняя")]);
  setEditorText("while x\nif\n");
  replyError();
  expect(screen.getByText("прежняя")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Схема от предыдущей версии кода");
  expect(
    within(screen.getByRole("list", { name: "Ошибки" })).getByRole("button"),
  ).toHaveTextContent("Строка 2: нет двоеточия");
  expect(screen.getByRole("toolbar", { name: "Код" }).parentElement).toHaveTextContent(
    "Есть ошибки",
  );
  fireEvent.click(screen.getByRole("button", { name: "К ошибке" }));
  expect(codeField()).toHaveFocus();
  expect(editorView().state.doc.lineAt(editorView().state.selection.main.head).number).toBe(2);
  expect(screen.getByRole("button", { name: "Экспорт" })).toBeDisabled();
});

test("ошибка без прежней схемы: «Ошибка в коде» и «Исправить»", () => {
  render(<HomePage />);
  replyReady();
  replyError();
  expect(screen.getByRole("heading", { name: "Ошибка в коде" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Исправить" }));
  expect(codeField()).toHaveFocus();
  expect(editorView().state.doc.lineAt(editorView().state.selection.main.head).number).toBe(2);
});

test("замечания: статус в панели схемы и список под кодом", () => {
  render(<HomePage />);
  replyReady();
  lastWorker().reply({
    type: "result",
    sheets: [textSheet("схема")],
    warnings: [{ line: 3, message: "Строка 3: for пока не поддерживается" }],
    errors: [],
  });
  expect(screen.getByRole("list", { name: "Предупреждения" })).toHaveTextContent(
    "for пока не поддерживается",
  );
  const chart = screen.getByRole("region", { name: "Схема" });
  expect(within(chart).getByRole("status")).toHaveTextContent("Есть замечания");
});

test("очистка: «Здесь появится схема», «Открыть пример» загружает пример", async () => {
  render(<HomePage />);
  replyReady();
  replyResult();
  await chooseExample("Очистить редактор");
  expect(editorText()).toBe("");
  expect(screen.getByRole("heading", { name: "Здесь появится схема" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Открыть пример" }));
  expect(editorText()).toBe(sampleCode);
  replyResult();
  replyResult();
  expect(lastWorker().codes.at(-1)).toBe(sampleCode);
});

test("название шаблона — в меню «Экспорт»; Ctrl+Z не меняет название", async () => {
  render(<HomePage />);
  replyReady();
  replyResult();
  await chooseExample("Большее из двух чисел");
  replyResult();
  fireEvent.click(screen.getByRole("button", { name: "Экспорт" }));
  expect(
    await screen.findByRole("menuitem", { name: /«Большее из двух чисел»/u }),
  ).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  act(() => {
    editorView().dispatch({ changes: { from: 0, insert: "#" }, userEvent: "input.type" });
  });
  expect(editorText().startsWith("#")).toBe(true);
  expect(editorText().slice(1)).toBe(starterTemplates[1].code);
});

test("справка: клавиши поля кода и области схемы", () => {
  render(<HomePage />);
  fireEvent.click(screen.getByRole("button", { name: "Справка" }));
  const dialog = screen.getByRole("dialog", { name: "Работа с Writechart" });
  expect(within(dialog).getByRole("region", { name: "Поле кода" })).toHaveTextContent(
    "Отменить правку",
  );
  expect(within(dialog).getByRole("region", { name: "Область схемы" })).toHaveTextContent("PgDn");
  expect(dialog).not.toHaveTextContent(/Поиск/u);
});

test("развёрнутая схема: код скрыт, Escape в области схемы возвращает вид", () => {
  render(<HomePage />);
  replyReady();
  replyResult();
  fireEvent.click(screen.getByRole("button", { name: "Развернуть схему" }));
  expect(document.getElementById("code-pane")).not.toBeVisible();
  fireEvent.keyDown(screen.getByRole("region", { name: "Область просмотра схемы" }), {
    key: "Escape",
  });
  expect(document.getElementById("code-pane")).toBeVisible();
  expect(screen.getByRole("button", { name: "Развернуть схему" })).toBeInTheDocument();
});

test("счётчик листов: «Лист 1 из 3», переход по меню снимает выделение", async () => {
  render(<HomePage />);
  replyReady();
  replyResult();
  setEditorText("x = 1\ny = 2\nz = 3");
  lastWorker().reply({
    type: "result",
    sheets: [{ svg: blocksSvg, width: 100, height: 100 }, textSheet("2"), textSheet("3")],
    sourceBlocks: [{ id: "a", sheet: 0, startLine: 1, endLine: 1 }],
    warnings: [],
    errors: [],
  } as never);
  select(0);
  expect(screen.getByRole("button", { name: "Строка 1: x" })).toHaveAttribute(
    "data-source-selected",
  );
  expect(screen.getByRole("button", { name: "Предыдущий лист" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Лист 1 из 3/u }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Лист 3" }));
  expect(document.querySelector("[data-source-selected]")).toBeNull();
});

test("телефон: блок выделяется, «Показать в коде» открывает код и строки", async () => {
  media.set("(max-width: 760px)", true);
  render(<HomePage />);
  replyReady();
  replyResult();
  setEditorText("x = 1\ny = 2\nz = 3");
  replyBlocks();
  expect(screen.getByRole("tab", { name: "Код" })).toHaveAttribute("aria-selected", "true");
  fireEvent.click(screen.getByRole("tab", { name: "Схема" }));
  fireEvent.click(screen.getByRole("button", { name: "Строки 2–3: y" }));
  expect(screen.getByText("Строка 2")).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Схема" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("button", { name: "Строки 2–3: y" })).toHaveAttribute(
    "data-source-selected",
  );
  fireEvent.click(screen.getByRole("button", { name: "Показать в коде" }));
  await waitFor(() =>
    expect(screen.getByRole("tab", { name: "Код" })).toHaveAttribute("aria-selected", "true"),
  );
  expect(selectedText()).toBe("y = 2\nz = 3");
});

test("телефон: отметка ошибки на вкладке «Код»", () => {
  media.set("(max-width: 760px)", true);
  render(<HomePage />);
  replyReady();
  replyResult();
  setEditorText("x\nif\n");
  replyError();
  fireEvent.click(screen.getByRole("tab", { name: "Схема" }));
  expect(screen.getByRole("img", { name: "Ошибка" })).toBeInTheDocument();
});
