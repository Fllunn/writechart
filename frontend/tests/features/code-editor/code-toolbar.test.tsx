import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { CodeEditor, type CodeEditorHandle } from "@/features/code-editor/code-editor";
import { CodeToolbar } from "@/features/code-editor/code-toolbar";
import type { EditorCursor } from "@/features/code-editor/editor-cursor";
import type { EditorLanguage } from "@/features/code-editor/editor-extensions";
import { downloadFile } from "@/lib/download-file";
import { editorText, typeText } from "../../support/code-editor";

vi.mock("@/lib/download-file", () => ({ downloadFile: vi.fn() }));
afterEach(() => vi.clearAllMocks());

const documents = { python: "x = 1\n", pascal: "begin end.", cpp: "", csharp: "" };

function Harness({ title = "Блок-схема", onNotice = vi.fn() }) {
  const editorRef = useRef<CodeEditorHandle>(null);
  const [language, setLanguage] = useState<EditorLanguage>("python");
  const [codes, setCodes] = useState<Record<EditorLanguage, string>>(documents);
  const code = codes[language];
  const [cursor, setCursor] = useState<EditorCursor>({
    line: 1,
    column: 1,
    canUndo: false,
    canRedo: false,
  });
  return (
    <>
      <CodeToolbar
        language={language}
        onLanguage={setLanguage}
        examples={<span>Примеры</span>}
        editorRef={editorRef}
        cursor={cursor}
        code={code}
        title={title}
        onNotice={onNotice}
      />
      <CodeEditor
        ref={editorRef}
        language={language}
        initialDocuments={documents}
        onChange={(text) => setCodes((previous) => ({ ...previous, [language]: text }))}
        onCursor={setCursor}
      />
    </>
  );
}

const button = (name: string) => screen.getByRole("button", { name });

test("отмена и повтор доступны по истории, отмена возвращает фокус в поле", () => {
  render(<Harness />);
  expect(button("Отменить правку")).toBeDisabled();
  expect(button("Повторить правку")).toBeDisabled();
  typeText("y");
  expect(button("Отменить правку")).toBeEnabled();
  fireEvent.click(button("Отменить правку"));
  expect(editorText()).toBe("x = 1\n");
  expect(document.activeElement).toHaveAttribute("aria-label", "Код программы");
  expect(button("Повторить правку")).toBeEnabled();
  fireEvent.click(button("Повторить правку"));
  expect(editorText()).toBe("yx = 1\n");
});

test("копирование: текст в буфере, подпись «Скопировано» на время", async () => {
  vi.useFakeTimers();
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  render(<Harness />);
  await act(async () => {
    fireEvent.click(button("Копировать код"));
  });
  expect(writeText).toHaveBeenCalledWith("x = 1\n");
  expect(button("Скопировано")).toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(1400);
  });
  expect(button("Копировать код")).toBeInTheDocument();
  vi.useRealTimers();
});

test("запрет буфера — уведомление про Ctrl+C", async () => {
  const onNotice = vi.fn();
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: () => Promise.reject(new Error("запрещено")) },
    configurable: true,
  });
  render(<Harness onNotice={onNotice} />);
  await act(async () => {
    fireEvent.click(button("Копировать код"));
  });
  expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("Ctrl+C"), "error");
});

test("«Скачать код» — имя из названия и расширение языка", async () => {
  render(<Harness title="Цикл" />);
  fireEvent.click(button("Действия с кодом"));
  fireEvent.click(await screen.findByRole("menuitem", { name: /Скачать код/u }));
  const [file, name] = vi.mocked(downloadFile).mock.calls[0] ?? [];
  expect(name).toBe("Цикл.py");
  expect(await (file as Blob).text()).toBe("x = 1\n");
});

async function chooseLanguage(name: string) {
  fireEvent.click(screen.getByRole("button", { name: /^Язык:/u }));
  fireEvent.click(await screen.findByRole("menuitem", { name }));
  fireEvent.click(button("Действия с кодом"));
}

test("Pascal — расширение .pas", async () => {
  render(<Harness />);
  await chooseLanguage("Pascal");
  fireEvent.click(await screen.findByRole("menuitem", { name: /\.pas/u }));
  expect(vi.mocked(downloadFile).mock.calls[0]?.[1]).toBe("Блок-схема.pas");
});

test.each([
  ["C++", "cpp"],
  ["C#", "cs"],
])("%s — расширение .%s; пустое поле — пункт недоступен", async (name, extension) => {
  render(<Harness />);
  await chooseLanguage(name);
  const item = await screen.findByRole("menuitem", { name: new RegExp(`\\.${extension}`, "u") });
  expect(item).toHaveAttribute("aria-disabled", "true");
});

test("меню языков: метки скрыты от чтения экрана, выбранный отмечен", async () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "Язык: Python" }));
  const menu = await screen.findByRole("menu", { name: "Выбор языка" });
  const items = within(menu).getAllByRole("menuitem");
  expect(items.map((item) => item.textContent)).toEqual(["Python", "Pascal", "C++", "C#"]);
  for (const item of items) {
    expect(item.querySelector("[data-language-badge]")).toHaveAttribute("aria-hidden", "true");
    expect(
      item.querySelector("[data-language-badge]")?.getAttribute("data-language-badge"),
    ).toMatch(/^(Py|Pas|C\+\+|C#)$/u);
  }
  expect(
    within(menu).getByRole("menuitem", { name: "Python" }).querySelector(".lucide-check"),
  ).not.toBeNull();
});
