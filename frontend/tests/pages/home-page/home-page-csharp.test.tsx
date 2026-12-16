import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { csharpSampleCode } from "@/features/flowchart/sample-code";
import { HomePage, showCommentsKey } from "@/pages/home-page/home-page";
import {
  lastWorker,
  replyReady,
  replyResult,
  stubWorker,
  textSheet,
} from "../../support/fake-worker";
import { clearStorageAroundTests } from "../../support/memory-storage";

const checkbox = () =>
  screen.getByRole<HTMLInputElement>("checkbox", { name: "Показывать комментарии" });

clearStorageAroundTests();

beforeEach(() => {
  stubWorker();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("C# и Python сохраняют свои черновики и строят предпросмотр заново", () => {
  localStorage.setItem(showCommentsKey, "true");
  render(<HomePage />);
  const language = screen.getByRole("combobox", { name: "Язык" });
  const template = screen.getByRole("combobox", { name: "Загрузить шаблон" });
  const code = screen.getByRole("textbox", { name: "Код программы" });
  expect(language).toHaveValue("python");
  const pythonWorker = lastWorker();
  expect(pythonWorker.init?.language).toBe("python");
  replyReady();
  replyResult();
  fireEvent.change(code, { target: { value: "x = 17" } });
  replyResult([textSheet("Схема Python")]);
  expect(screen.getByText("Схема Python")).toBeVisible();

  fireEvent.change(language, { target: { value: "csharp" } });
  expect(pythonWorker.terminated).toBe(true);
  expect(lastWorker().init?.language).toBe("csharp");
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
  replyReady();
  expect(lastWorker().requests.at(-1)).toEqual({
    type: "build",
    code: csharpSampleCode,
    comments: false,
    splitSheets: true,
  });
  replyResult();
  fireEvent.change(code, { target: { value: "int n = 23;" } });
  replyResult([textSheet("Схема C#")]);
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
