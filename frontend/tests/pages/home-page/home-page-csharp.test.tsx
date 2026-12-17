import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { csharpSampleCode } from "@/features/flowchart/sample-code";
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
  expect(language).toHaveValue("python");
  const pythonWorker = lastWorker();
  expect(pythonWorker.init?.language).toBe("python");
  replyReady();
  replyResult();
  setEditorText("x = 17");
  replyResult([textSheet("Схема Python")]);
  expect(screen.getByText("Схема Python")).toBeVisible();

  fireEvent.change(language, { target: { value: "csharp" } });
  expect(pythonWorker.terminated).toBe(true);
  expect(lastWorker().init?.language).toBe("csharp");
  expect(editorText()).toBe(csharpSampleCode);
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
  setEditorText("int n = 23;");
  replyResult([textSheet("Схема C#")]);
  expect(screen.getByText("Схема C#")).toBeVisible();

  fireEvent.change(language, { target: { value: "python" } });
  expect(editorText()).toBe("x = 17");
  expect(checkbox()).toBeEnabled();
  expect(checkbox()).toBeChecked();
  expect(screen.getByRole("combobox", { name: "Загрузить шаблон" })).toBeEnabled();
  expect(screen.queryByText("Схема C#")).not.toBeInTheDocument();
  fireEvent.change(language, { target: { value: "csharp" } });
  expect(editorText()).toBe("int n = 23;");
  expect(screen.queryByText("Схема C#")).not.toBeInTheDocument();
});
