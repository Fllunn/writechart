import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { sampleDocuments, starterTemplates } from "@writechart/core/sample-code";
import { HomePage } from "@/pages/home-page/home-page";
import * as downloads from "@/features/flowchart/export/download-sheet";
import { waitFor } from "@testing-library/react";
import {
  stubWorker,
  lastWorker,
  replyReady,
  replyResult,
  textSheet,
} from "../../support/fake-worker";
import { clearStorageAroundTests } from "../../support/memory-storage";
import { editorText, editorView, setEditorText, select, pressKey } from "../../support/code-editor";
import { chooseLanguage, chooseExample } from "../../support/home-page";
clearStorageAroundTests();
beforeEach(() => {
  stubWorker();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
test.each([true, false])("ручной проход без схемы, демонстрация %s", (demo) => {
  render(<HomePage />);
  replyReady();
  replyResult();
  if (demo) setEditorText("");
  start();
  if (demo) replyReady();
  else setEditorText("if x");
  const original = editorText();
  error();
  for (let i = 0; i < 3; i++) button("Далее");
  expect(screen.getByText(/После ввода корректного/)).toBeTruthy();
  button("Далее");
  expect(screen.getByText(/вписать в область/)).toBeTruthy();
  button("Далее");
  expect(screen.getByText(/найти его строки/)).toBeTruthy();
  button("Далее");
  button("Далее");
  expect(screen.getByText(/можно будет скачать/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Экспорт" }).hasAttribute("disabled")).toBe(true);
  expect(editorText()).toBe(original);
  button("Далее");
  button("Готово");
  expect(editorText()).toBe(demo ? "" : original);
});
const button = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
function start() {
  button("Справка");
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Пройти обучение" }),
  );
}
test("ввод, выбор языка, отмена и подтверждение замены", async () => {
  render(<HomePage />);
  replyReady();
  replyResult();
  button("Начать обучение");
  setEditorText("x = 123");
  expect(screen.getByText("1/8")).toBeTruthy();
  button("Далее");
  fireEvent.click(await screen.findByRole("menuitem", { name: /Pascal/ }));
  expect(screen.getByText("3/8")).toBeTruthy();
  button("Назад");
  fireEvent.click(await screen.findByRole("menuitem", { name: /Python/ }));
  const load = async () =>
    fireEvent.click(await screen.findByRole("menuitem", { name: "Сумма чётных чисел" }));
  await load();
  button("Отмена");
  expect(screen.getByText("3/8")).toBeTruthy();
  expect(editorText()).toBe("x = 123");
  button("Примеры");
  await load();
  button("Заменить");
  expect(editorText()).toBe(sampleDocuments.python);
  expect(screen.getByText("4/8")).toBeTruthy();
});
function error() {
  lastWorker().reply({
    type: "result",
    sheets: null,
    errors: [{ message: "ошибка" }],
    warnings: [],
  });
}
test("ошибка после ожидания, отмена и повтор, заголовок и база сравнения", async () => {
  render(<HomePage />);
  replyReady();
  replyResult();
  const example = starterTemplates[0]!;
  await chooseExample(example.title);
  replyResult();
  setEditorText("if x\n");
  select(2);
  const original = editorView();
  const worker = lastWorker();
  start();
  expect(screen.getByText(/Ждём завершения/)).toBeTruthy();
  error();
  expect(editorText()).toBe(sampleDocuments.python);
  expect(screen.getByText(/Ваш код останется/)).toBeTruthy();
  setEditorText("x = 5");
  button("Закрыть обучение");
  expect(editorView()).toBe(original);
  expect(editorText()).toBe("if x\n");
  expect(original.state.selection.main.head).toBe(2);
  pressKey("z", { ctrlKey: true });
  expect(editorText()).toBe(example.code);
  worker.reply({ type: "result", sheets: [textSheet("ok")], errors: [], warnings: [] });
  button("Экспорт");
  expect(await screen.findByRole("menuitem", { name: new RegExp(example.title) })).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  pressKey("y", { ctrlKey: true });
  expect(editorText()).toBe("if x\n");
  await chooseExample("Сумма чётных чисел");
  expect(screen.getByRole("alertdialog")).toBeTruthy();
});
test("после завершения возвращаются пустой документ и правки других языков", async () => {
  render(<HomePage />);
  setEditorText("x = 42");
  await chooseLanguage("Pascal");
  setEditorText("  ");
  start();
  expect(editorText()).toBe(sampleDocuments.pascal);
  expect(screen.getByText("На время обучения открыт пример кода.")).toBeTruthy();
  replyReady();
  replyResult();
  for (let i = 0; i < 8; i++) button("Далее");
  button("Готово");
  expect(editorText()).toBe("  ");
  await chooseLanguage("Python");
  expect(editorText()).toBe("x = 42");
});
test.each([true, false])(
  "ошибка или поздний ответ экспорта не завершают тур, ошибка %s",
  async (fails) => {
    const file = Promise.withResolvers<"downloaded">();
    const download = vi.spyOn(downloads, "downloadSheet").mockReturnValue(file.promise);
    render(<HomePage />);
    replyReady();
    replyResult();
    button("Начать обучение");
    for (let i = 0; i < 7; i++) button("Далее");
    fireEvent.click(await screen.findByRole("menuitem", { name: "SVG" }));
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    if (fails) file.reject(new Error("export"));
    else {
      button("Назад");
      button("Далее");
      file.resolve("downloaded");
    }
    await screen.findByText(fails ? /Не удалось скачать SVG/ : /Скачивание началось/);
    expect(screen.getByText("8/8")).toBeTruthy();
    button("Далее");
    expect(screen.getByText("Обучение завершено")).toBeTruthy();
    expect(download).toHaveBeenCalledOnce();
  },
);
test("после сбоя загрузки парсера новая правка не оставляет тур в ожидании", () => {
  render(<HomePage />);
  lastWorker().reply({ type: "failed", message: "нет парсера" });
  setEditorText("x = 123");
  start();
  expect(screen.getByText(/Ваш код останется/)).toBeTruthy();
  lastWorker().reply({ type: "failed", message: "нет парсера" });
  button("Далее");
  expect(screen.getByText("2/8")).toBeTruthy();
});
test("раннее нажатие Далее выполняется один раз после ответа воркера", () => {
  render(<HomePage />);
  button("Начать обучение");
  button("Далее");
  button("Далее");
  expect(screen.getByText("1/8")).toBeTruthy();
  replyReady();
  replyResult();
  expect(screen.getByText("2/8")).toBeTruthy();
});
