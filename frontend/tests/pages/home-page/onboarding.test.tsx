import { act, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { HomePage } from "@/pages/home-page/home-page";
import { stubWorker } from "../../support/fake-worker";
import { clearStorageAroundTests } from "../../support/memory-storage";
import { editorText, editorView, typeText } from "../../support/code-editor";
import { chooseExample } from "../../support/home-page";
import { readProgress, saveProgress } from "@/features/onboarding/progress";
clearStorageAroundTests();
beforeEach(() => {
  stubWorker();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const invitation = () => screen.queryByRole("complementary", { name: "Знакомство с Writechart" });
test("приглашение не забирает фокус, примеры не скрывают его", async () => {
  render(<HomePage />);
  expect(invitation()).not.toBeNull();
  expect(invitation()?.contains(document.activeElement)).toBe(false);
  await chooseExample("Сумма чётных чисел");
  expect(invitation()).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Закрыть приглашение" }));
  expect(invitation()).toBeNull();
  expect(readProgress().status).toBe("dismissed");
});
test("ввод сразу доступен", () => {
  render(<HomePage />);
  typeText("answer");
  expect(editorText()).toContain("answer");
  expect(invitation()).toBeNull();
});
test("вставка закрывает приглашение и сохраняет текст", () => {
  render(<HomePage />);
  act(() =>
    editorView().dispatch({ changes: { from: 0, insert: "paste" }, userEvent: "input.paste" }),
  );
  expect(invitation()).toBeNull();
  expect(editorText()).toContain("paste");
});

test.each(["new", "dismissed", "completed", "paused", "active"] as const)(
  "запуск из справки (%s)",
  async (status) => {
    const pending = status === "paused" || status === "active";
    if (status !== "new") saveProgress(pending ? { status, step: "chart" } : { status });
    render(<HomePage />);
    fireEvent.click(screen.getByRole("button", { name: "Справка" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Клавиши")).toBeTruthy();
    expect(dialog.getByText(/Масштаб меняется/)).toBeTruthy();
    const name = pending
      ? "Продолжить обучение"
      : status === "completed"
        ? "Пройти обучение заново"
        : "Пройти обучение";
    fireEvent.click(dialog.getByRole("button", { name }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(readProgress()).toEqual({ status: "active", step: pending ? "chart" : "code" });
  },
);
test("крестик на напоминании оставляет продолжение только в справке", async () => {
  saveProgress({ status: "active", step: "zoom" });
  render(<HomePage />);
  expect(screen.getByRole("button", { name: "Продолжить обучение" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Закрыть приглашение" }));
  expect(readProgress()).toEqual({ status: "paused", step: "zoom" });
  expect(invitation()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Справка" }));
  fireEvent.click(await screen.findByRole("button", { name: "Начать заново" }));
  expect(readProgress()).toEqual({ status: "active", step: "code" });
});
test("после перезагрузки можно продолжить сразу с прерванного шага", () => {
  saveProgress({ status: "active", step: "chart" });
  render(<HomePage />);
  fireEvent.click(screen.getByRole("button", { name: "Продолжить обучение" }));
  expect(invitation()).toBeNull();
  expect(readProgress()).toEqual({ status: "active", step: "chart" });
});
test("карточка объявляет шаг, исключает фон и снимает блокировку после выхода", () => {
  render(<HomePage />);
  const help = screen.getByRole("button", { name: "Справка" });
  const field = screen.getByRole("textbox", { name: "Код программы" });
  fireEvent.click(screen.getByRole("button", { name: "Начать обучение" }));
  expect(screen.getByText("1/8")).toHaveAttribute("aria-hidden", "true");
  expect(screen.getByText("Шаг 1 из 8").closest('[aria-live="polite"]')).toHaveTextContent(
    "Редактор кода",
  );
  expect(screen.queryByRole("button", { name: "Назад" })).toBeNull();
  expect(help.closest("[inert]")).not.toBeNull();
  expect(field.closest("[inert]")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Закрыть обучение" }));
  expect(help.closest("[inert]")).toBeNull();
  expect(readProgress()).toEqual({ status: "paused", step: "code" });
});
