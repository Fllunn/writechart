import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { HelpDialog } from "@/features/workspace/help-dialog";
import { helpSections } from "@/pages/home-page/help-sections";

test("справка показывает две группы и объединяет варианты повтора", () => {
  render(<HelpDialog sections={helpSections} />);
  fireEvent.click(screen.getByRole("button", { name: "Справка" }));
  const keys = within(screen.getByRole("region", { name: "Клавиши" }));
  expect(keys.getAllByRole("region")).toHaveLength(2);
  const rows = (name: string) =>
    within(keys.getByRole("region", { name }))
      .getAllByRole("listitem")
      .map((row) => row.textContent);
  expect(rows("Поле кода")).toEqual([
    "Отменить правкуCtrlZ",
    "Вернуть отменённую правкуCtrlShiftZилиCtrlY",
  ]);
  expect(
    keys.getByText("Чтобы использовать эти клавиши, сначала нажмите на область схемы."),
  ).toBeVisible();
  expect(rows("Область схемы")).toEqual([
    "Увеличить масштаб+",
    "Уменьшить масштаб−",
    "Вписать лист в окно0",
    "Следующий листPgDn",
    "Предыдущий листPgUp",
    "Следующий блокTab",
    "Предыдущий блокShiftTab",
    "Перейти к коду выбранного блокаEnter",
  ]);
});
