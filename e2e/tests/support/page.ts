// Элементы главной страницы после редизайна (#56): меню языка и примеров, диалог настроек,
// меню «Экспорт». Тест действует как пользователь: нажатиями и по ролям.
import { expect, type Download, type Page } from "@playwright/test";

const languageNames = { python: "Python", pascal: "Pascal", cpp: "C++", csharp: "C#" } as const;
export type Language = keyof typeof languageNames;

export const chartOf = (page: Page) => page.getByRole("figure", { name: "Блок-схема" });
/** Ждать построения схемы. На телефоне её вкладка скрыта (`hidden`): ищем и скрытую фигуру. */
export async function waitForChart(page: Page) {
  const figure = page.getByRole("figure", { name: "Блок-схема", includeHidden: true });
  await expect(figure.getByText("Начало", { exact: true })).toBeAttached();
}
export const codeOf = (page: Page) => page.getByRole("textbox", { name: "Код программы" });
export const languageButton = (page: Page) => page.getByRole("button", { name: /^Язык:/ });
export const staleBanner = (page: Page) => page.getByText("Схема от предыдущей версии кода");
export const exportButton = (page: Page) => page.getByRole("button", { name: "Экспорт" });

/** Выбрать язык в меню панели кода. */
export async function chooseLanguage(page: Page, language: Language) {
  await languageButton(page).click();
  await page.getByRole("menuitem", { name: languageNames[language], exact: true }).click();
  await expect(languageButton(page)).toHaveAccessibleName(`Язык: ${languageNames[language]}`);
}

/** Выбрать пример; `confirm` — подтвердить вопрос о замене кнопкой. */
export async function chooseExample(page: Page, label: string, confirm?: "Заменить" | "Очистить") {
  await page.getByRole("button", { name: "Примеры" }).click();
  await page.getByRole("menuitem", { name: label }).click();
  if (confirm) await page.getByRole("alertdialog").getByRole("button", { name: confirm }).click();
}

const settingsDialog = (page: Page) => page.getByRole("dialog", { name: "Настройки" });

/** Переключатель диалога «Настройки»; диалог открывается, если закрыт. */
export async function settingSwitch(page: Page, name: string) {
  const dialog = settingsDialog(page);
  if (!(await dialog.isVisible())) await page.getByRole("button", { name: "Настройки" }).click();
  return dialog.getByRole("switch", { name: new RegExp(`^${name}`) });
}

export async function closeSettings(page: Page) {
  const dialog = settingsDialog(page);
  if (!(await dialog.isVisible())) return;
  await dialog.getByRole("button", { name: "Готово" }).click();
  await expect(dialog).toBeHidden();
}

/** Включить или выключить настройку и закрыть диалог. */
export async function setSetting(page: Page, name: string, on: boolean) {
  const toggle = await settingSwitch(page, name);
  if ((await toggle.getAttribute("aria-checked")) !== String(on)) await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", String(on));
  await closeSettings(page);
}

/** Состояние настройки: открывает диалог, читает, закрывает. */
export async function expectSetting(page: Page, name: string, on: boolean) {
  await expect(await settingSwitch(page, name)).toHaveAttribute("aria-checked", String(on));
  await closeSettings(page);
}

export type ExportFormat = "SVG" | "PNG" | "draw.io";

/** Скачать файл из меню «Экспорт». */
export async function downloadExport(page: Page, format: ExportFormat): Promise<Download> {
  await expect(exportButton(page)).toBeEnabled();
  await exportButton(page).click();
  const started = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: new RegExp(`^${format.replace(".", "\\.")}`) }).click();
  return started;
}
