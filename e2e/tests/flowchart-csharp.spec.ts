import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { codeText, lineNumber } from "./support/code-editor";
import {
  chooseLanguage,
  closeSettings,
  downloadExport,
  exportButton,
  languageButton,
  setSetting,
  settingSwitch,
  staleBanner,
} from "./support/page";

async function expectPythonComments(page: Page) {
  const comments = await settingSwitch(page, "Показывать комментарии из кода");
  await expect(comments).not.toHaveAttribute("aria-disabled", "true");
  await closeSettings(page);
}

test("C# строит схему, выделяет ошибку, скачивает SVG и сохраняет черновики", async ({ page }) => {
  await page.goto("/");
  const code = page.getByRole("textbox", { name: "Код программы" });
  const chart = page.getByRole("figure", { name: "Блок-схема" });
  const errors = page.getByRole("list", { name: "Ошибки" });
  const line = lineNumber(page, 2);
  await expect(languageButton(page)).toHaveAccessibleName("Язык: Python");
  const pythonDraft = "draft = 19";
  await code.fill(pythonDraft);
  await expect(chart.getByText("draft = 19", { exact: true })).toBeVisible();

  const wasm = page.waitForResponse((response) =>
    /\/assets\/tree-sitter-c_sharp-[^/]+\.wasm$/.test(response.url()),
  );
  await chooseLanguage(page, "csharp");
  expect((await wasm).ok()).toBe(true);
  await expect(chart.getByText("Ввод n", { exact: true })).toBeVisible();
  await expect(chart.getByText("draft = 19", { exact: true })).toBeHidden();
  const comments = await settingSwitch(page, "Показывать комментарии из кода");
  await expect(comments).not.toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("dialog", { name: "Настройки" })).toContainText(
    "Комментарии попадут в экспорт",
  );
  await closeSettings(page);
  await page.getByRole("button", { name: "Примеры" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "Сумма чётных чисел",
    "Сложение двух чисел",
    "Большее из двух чисел",
    "Счёт от 1 до 10",
    "Площадь квадрата",
    "Демонстрация перехода в блок-схеме",
    "Очистить редактор",
  ]);
  await page.keyboard.press("Escape");

  await setSetting(page, "Разбивать схему на листы", false);
  const csharpDraft = "int n = 2;\nn += 3;\nConsole.WriteLine(n);";
  await code.fill(csharpDraft);
  await expect(chart.getByText("n += 3", { exact: true })).toBeVisible();
  await code.fill(csharpDraft.replace("n += 3;", "n += 3"));
  await expect(errors).toContainText("Строка 2: не хватает «;»");
  await expect(line).toHaveClass(/cm-error-line-number/);
  await expect(staleBanner(page)).toBeVisible();
  await expect(exportButton(page)).toBeDisabled();

  await code.fill(csharpDraft);
  await expect(errors).toBeHidden();
  await expect(line).not.toHaveClass(/cm-error-line-number/);
  await expect(staleBanner(page)).toBeHidden();
  const download = await downloadExport(page, "SVG");
  expect(download.suggestedFilename()).toBe("Сумма чётных чисел.svg");
  const svg = await readFile(await download.path(), "utf8");
  expect(svg).toContain("<svg");
  expect(svg).toContain("n += 3");

  await chooseLanguage(page, "python");
  await expect.poll(() => codeText(code)).toBe(pythonDraft);
  await expect(chart.getByText("draft = 19", { exact: true })).toBeVisible();
  await expectPythonComments(page);
  await chooseLanguage(page, "csharp");
  await expect.poll(() => codeText(code)).toBe(csharpDraft);
  await expect(chart.getByText("n += 3", { exact: true })).toBeVisible();
});
