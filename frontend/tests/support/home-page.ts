// Действия на главной странице, как у пользователя: меню, диалог настроек, примеры.
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect } from "vitest";

export type LanguageName = "Python" | "Pascal" | "C++" | "C#";

/** Выбрать язык в меню панели кода. */
export async function chooseLanguage(name: LanguageName) {
  fireEvent.click(screen.getByRole("button", { name: /^Язык:/u }));
  fireEvent.click(await screen.findByRole("menuitem", { name }));
}

/** Пункты меню «Примеры» (меню остаётся открытым). */
export async function exampleItems() {
  fireEvent.click(screen.getByRole("button", { name: "Примеры" }));
  const menu = await screen.findByRole("menu", { name: "Выбор примера" });
  return within(menu).getAllByRole("menuitem");
}

/** Выбрать пример; `confirm` — подтвердить вопрос о замене. */
export async function chooseExample(name: string, confirm?: "Заменить" | "Очистить") {
  fireEvent.click(screen.getByRole("button", { name: "Примеры" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: new RegExp(`^${name}`, "u") }));
  if (confirm) {
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: confirm }));
  }
}

/** Диалог «Настройки»: открыть, если закрыт. */
export function settingsDialog() {
  const open = screen.queryByRole("dialog", { name: "Настройки" });
  if (open) return open;
  fireEvent.click(screen.getByRole("button", { name: "Настройки" }));
  return screen.getByRole("dialog", { name: "Настройки" });
}

/** Переключатель в диалоге настроек. */
export const settingSwitch = (name: string) =>
  within(settingsDialog()).getByRole<HTMLButtonElement>("switch", {
    name: new RegExp(`^${name}`, "u"),
  });

/** Закрыть диалог настроек кнопкой «Готово» и дождаться закрытия. */
export async function closeSettings() {
  const dialog = screen.queryByRole("dialog", { name: "Настройки" });
  if (!dialog) return;
  fireEvent.click(within(dialog).getByRole("button", { name: "Готово" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Настройки" })).toBeNull());
}
