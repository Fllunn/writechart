import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { codeText, lineNumber } from "./support/code-editor";

test("C# строит схему, выделяет ошибку, скачивает SVG и сохраняет черновики", async ({ page }) => {
  await page.goto("/");
  const code = page.getByRole("textbox", { name: "Код программы" });
  const language = page.getByRole("combobox", { name: "Язык" });
  const chart = page.getByRole("figure", { name: "Блок-схема" });
  const errors = page.getByRole("list", { name: "Ошибки" });
  const line = lineNumber(page, 2);
  await expect(language).toHaveValue("python");
  const pythonDraft = "draft = 19";
  await code.fill(pythonDraft);
  await expect(chart.getByText("draft = 19", { exact: true })).toBeVisible();

  const wasm = page.waitForResponse((response) =>
    /\/assets\/tree-sitter-c_sharp-[^/]+\.wasm$/.test(response.url()),
  );
  await language.selectOption("csharp");
  expect((await wasm).ok()).toBe(true);
  await expect(chart.getByText("Ввод n", { exact: true })).toBeVisible();
  await expect(chart.getByText("draft = 19", { exact: true })).toBeHidden();
  await expect(page.getByRole("combobox", { name: "Загрузить шаблон" })).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: "Показывать комментарии" })).toBeDisabled();

  await page.getByRole("checkbox", { name: "Разбивать на листы" }).uncheck();
  const csharpDraft = "int n = 2;\nn += 3;\nConsole.WriteLine(n);";
  await code.fill(csharpDraft);
  await expect(chart.getByText("n += 3", { exact: true })).toBeVisible();
  await code.fill(csharpDraft.replace("n += 3;", "n += 3"));
  await expect(errors).toContainText("Строка 2: не хватает «;»");
  await expect(line).toHaveClass(/cm-error-line-number/);
  await expect(chart.getByText("схема устарела")).toBeVisible();
  const downloadSvg = chart.getByRole("button", { name: "Скачать SVG" });
  await expect(downloadSvg).toBeDisabled();

  await code.fill(csharpDraft);
  await expect(errors).toBeHidden();
  await expect(line).not.toHaveClass(/cm-error-line-number/);
  await expect(chart.getByText("схема устарела")).toBeHidden();
  const [download] = await Promise.all([page.waitForEvent("download"), downloadSvg.click()]);
  expect(download.suggestedFilename()).toMatch(/\.svg$/);
  const svg = await readFile(await download.path(), "utf8");
  expect(svg).toContain("<svg");
  expect(svg).toContain("n += 3");

  await language.selectOption("python");
  await expect.poll(() => codeText(code)).toBe(pythonDraft);
  await expect(chart.getByText("draft = 19", { exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Загрузить шаблон" })).toBeEnabled();
  await language.selectOption("csharp");
  await expect.poll(() => codeText(code)).toBe(csharpDraft);
  await expect(chart.getByText("n += 3", { exact: true })).toBeVisible();
});
