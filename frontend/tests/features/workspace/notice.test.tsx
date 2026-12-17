import { act, fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Notice } from "@/features/workspace/notice";
import { noticeDurationMs, useNotice, type Notify } from "@/features/workspace/use-notice";

const holder: { notify: Notify } = { notify: () => {} };
const notify: Notify = (...args) => holder.notify(...args);

function Harness() {
  const state = useNotice();
  useEffect(() => {
    holder.notify = state.notify;
  });
  return (
    <Notice
      notice={state.notice}
      onDismiss={state.dismiss}
      onPause={state.pause}
      onResume={state.resume}
    />
  );
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("исчезает через 4 секунды", () => {
  render(<Harness />);
  act(() => {
    notify("Скачивание началось");
  });
  expect(screen.getByRole("status")).toHaveTextContent("Скачивание началось");
  act(() => {
    vi.advanceTimersByTime(noticeDurationMs - 1);
  });
  expect(screen.getByRole("status")).toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(screen.queryByRole("status")).toBeNull();
});

test("новое заменяет прежнее и начинает отсчёт заново", () => {
  render(<Harness />);
  act(() => {
    notify("Первое");
  });
  act(() => {
    vi.advanceTimersByTime(3000);
  });
  act(() => {
    notify("Второе");
  });
  expect(screen.getAllByRole("status")).toHaveLength(1);
  act(() => {
    vi.advanceTimersByTime(3000);
  });
  expect(screen.getByRole("status")).toHaveTextContent("Второе");
});

test("пауза при наведении; после ухода указателя — ещё 4 секунды", () => {
  render(<Harness />);
  act(() => {
    notify("Строка 7");
  });
  fireEvent.pointerEnter(screen.getByRole("status"));
  act(() => {
    vi.advanceTimersByTime(10_000);
  });
  expect(screen.getByRole("status")).toBeInTheDocument();
  fireEvent.pointerLeave(screen.getByRole("status"));
  act(() => {
    vi.advanceTimersByTime(noticeDurationMs - 1);
  });
  expect(screen.getByRole("status")).toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(screen.queryByRole("status")).toBeNull();
});

test("пауза при фокусе", () => {
  render(<Harness />);
  act(() => {
    notify("Строка 7");
  });
  const close = screen.getByRole("button", { name: "Закрыть уведомление" });
  fireEvent.focus(close);
  act(() => {
    vi.advanceTimersByTime(10_000);
  });
  expect(screen.getByRole("status")).toBeInTheDocument();
  fireEvent.blur(close);
  act(() => {
    vi.advanceTimersByTime(noticeDurationMs);
  });
  expect(screen.queryByRole("status")).toBeNull();
});

test("ошибка — alert; кнопка закрытия убирает уведомление", () => {
  render(<Harness />);
  act(() => {
    notify("Не удалось скачать файл", { tone: "error" });
  });
  expect(screen.getByRole("alert")).toHaveTextContent("Не удалось скачать файл");
  fireEvent.click(screen.getByRole("button", { name: "Закрыть уведомление" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("кнопка действия выполняет его и закрывает уведомление", () => {
  const run = vi.fn();
  render(<Harness />);
  act(() => {
    notify("Строка 7", { action: { label: "Показать в коде", run } });
  });
  fireEvent.click(screen.getByRole("button", { name: "Показать в коде" }));
  expect(run).toHaveBeenCalledOnce();
  expect(screen.queryByRole("status")).toBeNull();
});
