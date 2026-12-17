import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { HelpDialog } from "@/features/workspace/help-dialog";

const sections = [
  { title: "Поле кода", rows: [{ label: "Отменить правку", keys: ["Ctrl", "Z"] }] },
  { title: "Область схемы", rows: [{ label: "Вписать лист", keys: ["0"] }] },
];

test("справка показывает клавиши обеих таблиц и не содержит поиска", () => {
  render(<HelpDialog sections={sections} />);
  fireEvent.click(screen.getByRole("button", { name: "Справка" }));
  const dialog = screen.getByRole("dialog", { name: "Работа с Writechart" });
  const code = within(dialog).getByRole("region", { name: "Поле кода" });
  expect(code).toHaveTextContent("Отменить правку");
  expect(within(code).getAllByText(/^(Ctrl|Z)$/u)).toHaveLength(2);
  expect(within(dialog).getByRole("region", { name: "Область схемы" })).toHaveTextContent(
    "Вписать лист0",
  );
  expect(dialog).not.toHaveTextContent(/Поиск/u);
});
