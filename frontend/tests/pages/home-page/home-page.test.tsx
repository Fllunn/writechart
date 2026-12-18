import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  cppSampleCode,
  pascalSampleCode,
  sampleCode,
  starterTemplates,
} from "@writechart/core/sample-code";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  legacyCommentsKey as showCommentsKey,
  legacySplitSheetsKey as splitSheetsKey,
} from "@/features/settings/legacy-settings";
import { settingsStorageKey } from "@/features/settings/settings-model";
import { HomePage } from "@/pages/home-page/home-page";
import { editorText, setEditorText } from "../../support/code-editor";
import {
  lastWorker,
  replyReady,
  replyResult,
  stubWorker,
  textSheet,
} from "../../support/fake-worker";
import {
  chooseExample,
  chooseLanguage,
  closeSettings,
  exampleItems,
  settingSwitch,
} from "../../support/home-page";
import { breakStorage, clearStorageAroundTests } from "../../support/memory-storage";

const comments = () => settingSwitch("Показывать комментарии из кода");
const labels = (items: HTMLElement[]) => items.map((item) => item.textContent);

clearStorageAroundTests();

beforeEach(() => {
  stubWorker();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("переключение языка сохраняет оба черновика и сбрасывает прежний предпросмотр", async () => {
  localStorage.setItem(showCommentsKey, "true");
  render(<HomePage />);
  const python = lastWorker();
  replyReady();
  replyResult();
  setEditorText("x = 31");
  replyResult([textSheet("схема Python")]);
  const oldReply = python.onmessage;

  await chooseLanguage("Pascal");
  expect(python.terminated).toBe(true);
  expect(lastWorker().init?.language).toBe("pascal");
  expect(editorText()).toBe(pascalSampleCode);
  expect(comments()).not.toHaveAttribute("aria-disabled", "true");
  expect(comments()).toBeChecked();
  await closeSettings();
  expect(labels(await exampleItems())).toEqual([
    "Сумма чётных чисел",
    "Сложение двух чисел",
    "Большее из двух чисел",
    "Счёт от 1 до 10",
    "Площадь квадрата",
    "Демонстрация перехода в блок-схеме",
    "Очистить редактор",
  ]);
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  expect(screen.queryByText("схема Python")).toBeNull();
  act(() =>
    oldReply?.({
      data: { type: "result", sheets: [textSheet("опоздавшая схема")], warnings: [], errors: [] },
    }),
  );
  expect(screen.queryByText("опоздавшая схема")).toBeNull();

  replyReady();
  expect(lastWorker().requests.at(-1)?.comments).toBe(true);
  replyResult();
  const pascal = "begin writeln(17) end.";
  setEditorText(pascal);
  replyResult([textSheet("схема Pascal")]);
  act(() =>
    oldReply?.({
      data: { type: "result", sheets: [textSheet("опоздавшая схема")], warnings: [], errors: [] },
    }),
  );
  expect(screen.getByText("схема Pascal")).toBeInTheDocument();

  await chooseLanguage("Python");
  expect(editorText()).toBe("x = 31");
  expect(screen.queryByText("схема Pascal")).toBeNull();
  expect(lastWorker().init?.language).toBe("python");

  await chooseLanguage("Pascal");
  expect(editorText()).toBe(pascal);
  expect(screen.queryByText("схема Pascal")).toBeNull();
});

test("C++ строится в своём воркере со своим черновиком и общей настройкой комментариев", async () => {
  localStorage.setItem(showCommentsKey, "true");
  render(<HomePage />);
  replyReady();
  replyResult();

  await chooseLanguage("C++");
  expect(lastWorker().init?.language).toBe("cpp");
  expect(editorText()).toBe(cppSampleCode);
  expect(comments()).toBeChecked();
  await closeSettings();
  replyReady();
  expect(lastWorker().requests.at(-1)).toMatchObject({ code: cppSampleCode, comments: true });

  const cpp = "int main() { std::cout << 17; }";
  setEditorText(cpp);
  await chooseLanguage("Python");
  expect(editorText()).toBe(sampleCode);
  await chooseLanguage("C++");
  expect(editorText()).toBe(cpp);
});

describe("примеры", () => {
  test("в Python шесть примеров, при открытии выбран первый", async () => {
    render(<HomePage />);
    expect(labels(await exampleItems())).toEqual([
      "Сумма чётных чисел",
      "Сложение двух чисел",
      "Большее из двух чисел",
      "Счёт от 1 до 10",
      "Площадь квадрата",
      "Демонстрация перехода в блок-схеме",
      "Очистить редактор",
    ]);
    expect(editorText()).toBe(sampleCode);
  });

  test("выбор после правки спрашивает, заменяет код и строит схему с текущими настройками", async () => {
    localStorage.setItem(showCommentsKey, "true");
    localStorage.setItem(splitSheetsKey, "false");
    render(<HomePage />);
    replyReady();
    replyResult();

    setEditorText("x = 5");
    replyResult();

    const template = starterTemplates[0];
    await chooseExample(template.title, "Заменить");

    expect(editorText()).toBe(template.code);
    expect(lastWorker().requests.at(-1)).toEqual({
      type: "build",
      code: template.code,
      comments: true,
      splitSheets: false,
    });
  });

  test("после правки можно повторно загрузить тот же шаблон", async () => {
    render(<HomePage />);
    replyReady();
    replyResult();

    const template = starterTemplates[1];
    await chooseExample(template.title);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    replyResult();

    setEditorText(template.code + "print(total * 2)\n");
    expect(editorText()).toBe(template.code + "print(total * 2)\n");
    replyResult();

    await chooseExample(template.title, "Заменить");
    expect(editorText()).toBe(template.code);
    expect(lastWorker().requests.at(-1)?.code).toBe(template.code);
  });
});

describe("настройка «Показывать комментарии из кода»", () => {
  test("отключение комментариев в Pascal применяется и к Python", async () => {
    localStorage.setItem(showCommentsKey, "true");
    render(<HomePage />);
    await chooseLanguage("Pascal");
    replyReady();
    replyResult();
    fireEvent.click(comments());
    expect(comments()).not.toBeChecked();
    expect(lastWorker().requests.at(-1)?.comments).toBe(false);
    await closeSettings();
    await chooseLanguage("Python");
    replyReady();
    expect(comments()).not.toBeChecked();
    expect(lastWorker().requests.at(-1)?.comments).toBe(false);
  });

  test("при первом открытии включена, схема строится с комментариями", () => {
    render(<HomePage />);
    replyReady();
    expect(comments()).toBeChecked();
    expect(lastWorker().requests.at(-1)?.comments).toBe(true);
  });

  test("выключение перестраивает схему без комментариев и запоминается", () => {
    render(<HomePage />);
    replyReady();
    replyResult();
    fireEvent.click(comments());
    expect(comments()).not.toBeChecked();
    expect(lastWorker().requests.at(-1)?.comments).toBe(false);
    expect(JSON.parse(localStorage.getItem(settingsStorageKey) ?? "{}").settings.comments).toBe(
      false,
    );
  });

  test("при повторном открытии настройка восстанавливается", () => {
    localStorage.setItem(showCommentsKey, "true");
    render(<HomePage />);
    replyReady();
    expect(comments()).toBeChecked();
    expect(lastWorker().requests.at(-1)?.comments).toBe(true);
  });

  test("хранилище недоступно: страница открывается, настройка включена и переключается", () => {
    breakStorage();
    render(<HomePage />);
    replyReady();
    replyResult();
    expect(comments()).toBeChecked();
    fireEvent.click(comments());
    expect(comments()).not.toBeChecked();
    expect(lastWorker().requests.at(-1)?.comments).toBe(false);
  });
});

describe("настройка «Разбивать схему на листы»", () => {
  const split = () => settingSwitch("Разбивать схему на листы");

  test("при первом открытии включена, схема строится листами", () => {
    render(<HomePage />);
    replyReady();
    expect(split()).toBeChecked();
    expect(lastWorker().requests.at(-1)?.splitSheets).toBe(true);
  });

  test("выключение перестраивает схему одной картинкой и запоминается", () => {
    render(<HomePage />);
    replyReady();
    replyResult([textSheet("первый"), textSheet("второй")]);
    expect(screen.getByText("Лист 2")).toBeInTheDocument();
    fireEvent.click(split());
    expect(split()).not.toBeChecked();
    expect(lastWorker().requests.at(-1)?.splitSheets).toBe(false);
    expect(JSON.parse(localStorage.getItem(settingsStorageKey) ?? "{}").settings.splitSheets).toBe(
      false,
    );
    replyResult([textSheet("целиком")]);
    expect(screen.queryByText(/Лист \d/u)).toBeNull();
  });

  test("при повторном открытии выключенная настройка восстанавливается", () => {
    localStorage.setItem(splitSheetsKey, "false");
    render(<HomePage />);
    replyReady();
    expect(split()).not.toBeChecked();
    expect(lastWorker().requests.at(-1)?.splitSheets).toBe(false);
  });

  test("хранилище недоступно: настройка включена и переключается", () => {
    breakStorage();
    render(<HomePage />);
    replyReady();
    replyResult();
    expect(split()).toBeChecked();
    fireEvent.click(split());
    expect(split()).not.toBeChecked();
    expect(lastWorker().requests.at(-1)?.splitSheets).toBe(false);
  });
});
