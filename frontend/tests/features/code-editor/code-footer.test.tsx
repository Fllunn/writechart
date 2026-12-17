import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CodeFooter, type CodeStatus } from "@/features/code-editor/code-footer";

const cursor = { line: 4, column: 13, canUndo: false, canRedo: false };
const errors = [{ message: "Строка 2: нет двоеточия", line: 2 }];
const warnings = [{ message: "Строка 3: for пока не поддерживается", line: 3 }];

function setup(status: CodeStatus) {
  const onGoTo = vi.fn();
  render(
    <CodeFooter
      status={status}
      errors={errors}
      warnings={warnings}
      cursor={cursor}
      onGoTo={onGoTo}
    />,
  );
  return onGoTo;
}

test("положение курсора «Строка N, позиция M»", () => {
  setup(null);
  expect(screen.getByText("Строка 4, позиция 13")).toBeInTheDocument();
});

test("всё в порядке — статуса и сообщений нет", () => {
  setup(null);
  expect(screen.getByRole("status")).toHaveTextContent(/^$/u);
  expect(screen.queryByRole("list")).toBeNull();
});

test.each([
  ["empty", "Нет кода"],
  ["updating", "Обновление…"],
  ["error", "Есть ошибки"],
  ["warning", "Есть замечания"],
] as const)("статус %s → «%s»", (status, text) => {
  setup(status);
  expect(screen.getByRole("status")).toHaveTextContent(text);
});

test("ошибка: список ошибок, нажатие ведёт к строке", () => {
  const onGoTo = setup("error");
  fireEvent.click(screen.getByRole("button", { name: "Строка 2: нет двоеточия" }));
  expect(onGoTo).toHaveBeenCalledWith(2);
  expect(screen.queryByRole("list", { name: "Предупреждения" })).toBeNull();
});

test("замечания: список предупреждений, нажатие ведёт к строке", () => {
  const onGoTo = setup("warning");
  fireEvent.click(screen.getByRole("button", { name: "Строка 3: for пока не поддерживается" }));
  expect(onGoTo).toHaveBeenCalledWith(3);
});

test("сообщение без строки недоступно для нажатия", () => {
  render(
    <CodeFooter
      status="error"
      errors={[{ message: "Не удалось подготовить" }]}
      warnings={[]}
      cursor={cursor}
      onGoTo={vi.fn()}
    />,
  );
  expect(screen.getByRole("button", { name: "Не удалось подготовить" })).toBeDisabled();
});
