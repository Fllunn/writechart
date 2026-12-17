// Поле кода CodeMirror снаружи, как его видит пользователь: строки на экране, выделение,
// номера строк. CodeMirror рисует только видимые строки, поэтому полный текст длинного
// кода берётся копированием (Ctrl+A, Ctrl+C) — см. `copiedCode`.
import type { Locator, Page } from "@playwright/test";

export const codeField = (page: Page) => page.getByRole("textbox", { name: "Код программы" });

/** Текст видимых строк поля, строки через перевод строки. */
export const codeText = async (code: Locator) =>
  (await code.locator(".cm-line").allTextContents()).join("\n");

/** Выделенный в поле текст. */
export const selectedCode = (page: Page) =>
  page.evaluate(() => globalThis.getSelection()?.toString() ?? "");

/** Номер строки в колонке номеров. */
export const lineNumber = (page: Page, line: number) =>
  page.locator(".cm-lineNumbers .cm-gutterElement", { hasText: new RegExp(`^${line}$`) });

/** Прокрутка поля кода. */
export const codeScrollTop = (page: Page) =>
  page.locator(".cm-scroller").evaluate((node) => node.scrollTop);

/** Весь текст поля через буфер обмена: Ctrl+A, Ctrl+C. Нужны права clipboard-read/write. */
export async function copiedCode(page: Page, code: Locator): Promise<string> {
  await code.press("Control+a");
  await code.press("Control+c");
  return page.evaluate(() => navigator.clipboard.readText());
}

/**
 * Заменить весь текст, как пользователь: Ctrl+A и вставка. `fill` выделяет только
 * отрисованные строки, поэтому длинный код им не заменить.
 */
export async function replaceCode(page: Page, code: Locator, text: string) {
  await code.press("Control+a");
  await page.keyboard.insertText(text);
}
