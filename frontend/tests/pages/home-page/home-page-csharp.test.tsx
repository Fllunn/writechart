import { act, fireEvent, render, screen } from "@testing-library/react";
import { csharpSampleCode } from "@writechart/core/sample-code";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { legacyCommentsKey as showCommentsKey } from "@/features/settings/legacy-settings";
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
  chooseLanguage,
  closeSettings,
  exampleItems,
  settingSwitch,
} from "../../support/home-page";
import { clearStorageAroundTests } from "../../support/memory-storage";

const comments = () => settingSwitch("Показывать комментарии из кода");

clearStorageAroundTests();

beforeEach(() => {
  stubWorker();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("C# и Python сохраняют свои черновики и строят предпросмотр заново", async () => {
  localStorage.setItem(showCommentsKey, "true");
  render(<HomePage />);
  expect(screen.getByRole("button", { name: "Язык: Python" })).toBeInTheDocument();
  const pythonWorker = lastWorker();
  expect(pythonWorker.init?.language).toBe("python");
  replyReady();
  replyResult();
  setEditorText("x = 17");
  replyResult([textSheet("Схема Python")]);
  expect(screen.getByText("Схема Python")).toBeVisible();

  await chooseLanguage("C#");
  expect(pythonWorker.terminated).toBe(true);
  expect(lastWorker().init?.language).toBe("csharp");
  expect(editorText()).toBe(csharpSampleCode);
  expect(comments()).not.toHaveAttribute("aria-disabled", "true");
  expect(comments()).toHaveAccessibleDescription("Комментарии попадут в экспорт");
  await closeSettings();
  const items = await exampleItems();
  expect(items.map((item) => item.textContent)).toEqual([
    "Сумма чётных чисел",
    "Сложение двух чисел",
    "Большее из двух чисел",
    "Счёт от 1 до 10",
    "Площадь квадрата",
    "Демонстрация перехода в блок-схеме",
    "Очистить редактор",
  ]);
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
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
  replyReady();
  expect(lastWorker().requests.at(-1)).toEqual({
    type: "build",
    code: csharpSampleCode,
    comments: true,
    splitSheets: true,
  });
  replyResult();
  setEditorText("int n = 23;");
  replyResult([textSheet("Схема C#")]);
  expect(screen.getByText("Схема C#")).toBeVisible();
  expect(screen.getByRole("button", { name: "Экспорт" })).toBeEnabled();

  await chooseLanguage("Python");
  expect(editorText()).toBe("x = 17");
  expect(comments()).not.toHaveAttribute("aria-disabled", "true");
  expect(comments()).toBeChecked();
  await closeSettings();
  expect(await exampleItems()).toHaveLength(7);
  expect(screen.queryByText("Схема C#")).not.toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  await chooseLanguage("C#");
  expect(editorText()).toBe("int n = 23;");
  expect(screen.queryByText("Схема C#")).not.toBeInTheDocument();
});
