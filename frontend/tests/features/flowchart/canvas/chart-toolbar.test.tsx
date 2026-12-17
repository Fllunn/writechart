import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ChartToolbar } from "@/features/flowchart/canvas/chart-toolbar";
import type { ChartState } from "@/features/flowchart/canvas/chart-status";
import { EmptyChart } from "@/features/flowchart/canvas/empty-chart";
import { StaleBanner } from "@/features/flowchart/canvas/stale-banner";

function toolbar(props: Partial<Parameters<typeof ChartToolbar>[0]> = {}) {
  const onSheet = vi.fn();
  const onToggleExpanded = vi.fn();
  render(
    <ChartToolbar
      state={null}
      sheetCount={1}
      currentSheet={0}
      onSheet={onSheet}
      expanded={false}
      onToggleExpanded={onToggleExpanded}
      {...props}
    />,
  );
  return { onSheet, onToggleExpanded };
}

test("заголовок «Блок-схема»; без ошибок и замечаний статуса нет", () => {
  toolbar();
  expect(screen.getByRole("heading", { name: "Блок-схема" })).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(/^$/u);
});

test.each([
  ["updating", "Обновление…"],
  ["error", "Ошибка"],
  ["warning", "Есть замечания"],
  ["empty", "Нет кода"],
] as const)("статус %s → «%s»", (state: ChartState, text) => {
  toolbar({ state });
  expect(screen.getByRole("status")).toHaveTextContent(text);
});

test("один лист — счётчика нет", () => {
  toolbar();
  expect(screen.queryByRole("group", { name: "Листы" })).toBeNull();
});

test("счётчик листов: кнопки недоступны на краях, меню переходит к листу", async () => {
  const { onSheet } = toolbar({ sheetCount: 3, currentSheet: 2 });
  expect(screen.getByRole("button", { name: /Лист 3 из 3/u })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Следующий лист" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Предыдущий лист" }));
  expect(onSheet).toHaveBeenLastCalledWith(1);
  fireEvent.click(screen.getByRole("button", { name: /Лист 3 из 3/u }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Лист 1" }));
  expect(onSheet).toHaveBeenLastCalledWith(0);
});

test("первый лист — «Предыдущий лист» недоступна", () => {
  toolbar({ sheetCount: 2, currentSheet: 0 });
  expect(screen.getByRole("button", { name: "Предыдущий лист" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Следующий лист" })).toBeEnabled();
});

test("развернуть и свернуть", () => {
  const { onToggleExpanded } = toolbar();
  fireEvent.click(screen.getByRole("button", { name: "Развернуть схему" }));
  expect(onToggleExpanded).toHaveBeenCalledOnce();
});

test("развёрнутая схема — кнопка «Свернуть схему»", () => {
  toolbar({ expanded: true });
  expect(screen.getByRole("button", { name: "Свернуть схему" })).toBeInTheDocument();
});

test("плашка устаревшей схемы ведёт к ошибке", () => {
  const onGoToError = vi.fn();
  render(<StaleBanner onGoToError={onGoToError} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Схема от предыдущей версии кода");
  fireEvent.click(screen.getByRole("button", { name: "К ошибке" }));
  expect(onGoToError).toHaveBeenCalledOnce();
});

test("пустая область: строится, ошибка, пустое поле", () => {
  const onFix = vi.fn();
  const onSample = vi.fn();
  const { rerender } = render(<EmptyChart state={{ kind: "building" }} />);
  expect(screen.getByRole("status")).toHaveTextContent("Строим схему…");
  rerender(<EmptyChart state={{ kind: "error", message: "Строка 1: ошибка", onFix }} />);
  expect(screen.getByRole("heading", { name: "Ошибка в коде" })).toBeInTheDocument();
  expect(screen.getByText("Строка 1: ошибка")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Исправить" }));
  expect(onFix).toHaveBeenCalledOnce();
  rerender(<EmptyChart state={{ kind: "empty", onSample }} />);
  expect(screen.getByRole("heading", { name: "Здесь появится схема" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Открыть пример" }));
  expect(onSample).toHaveBeenCalledOnce();
});
