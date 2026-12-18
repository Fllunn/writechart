import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { codeScrollTop, replaceCode, selectedCode } from "./support/code-editor";
import { chooseLanguage, downloadExport, staleBanner } from "./support/page";

for (const language of ["python", "pascal", "cpp", "csharp"] as const) {
  test(`блок и код связаны для ${language}`, async ({ page }) => {
    await page.goto("/");
    await chooseLanguage(page, language);
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    const block = chart.getByRole("button", { name: /^Строк[аи] \d+/ }).first();
    const code = page.getByRole("textbox", { name: "Код программы" });
    await block.click();
    await expect(code).toBeFocused();
    await expect.poll(() => selectedCode(page)).toMatch(/\S/);
    await expect(block).toHaveAttribute("data-source-selected", "");
    await code.press("ArrowLeft");
    await expect(chart.locator("[data-source-selected]")).toHaveCount(1);
    await expect(code).toBeFocused();
  });
}

test("клавиатура выделяет многострочный блок на другом листе без изменения экспорта", async ({
  page,
}) => {
  await page.goto("/");
  const code = page.getByRole("textbox", { name: "Код программы" });
  const chart = page.getByRole("figure", { name: "Блок-схема" });
  const finalExpression = "total = (\n    x179 + 1\n)";
  const source = [...Array.from({ length: 180 }, (_, i) => `x${i} = ${i}`), finalExpression].join(
    "\n",
  );
  await code.fill(source);
  const finalBlock = { name: /^Строки 181–183:/ };
  const lastBlock = chart.getByRole("button", finalBlock);
  await expect(chart.getByTestId("flowchart-sheet").nth(1)).toBeAttached();
  await expect(lastBlock).toBeAttached();
  // Ввод уже поставил курсор в конец: сначала в начало, чтобы клавиатура сменила блок.
  await code.press("Control+Home");
  await code.press("Control+End");
  await expect(lastBlock).toHaveAttribute("data-source-selected", "");
  const viewport = chart.getByRole("region", { name: "Область просмотра схемы" });
  await expect.poll(() => viewport.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await expect(code).toBeFocused();
  await lastBlock.focus();
  await lastBlock.press("Enter");
  await expect.poll(() => selectedCode(page)).toBe(finalExpression);
  await expect(code).toBeFocused();
  await expect.poll(() => codeScrollTop(page)).toBeGreaterThan(0);

  // Блок виден, поэтому его лист — текущий: «Экспорт» скачивает этот лист.
  const download = await downloadExport(page, "SVG");
  expect(download.suggestedFilename()).toMatch(/^Сумма чётных чисел-лист-\d+\.svg$/);
  const svg = await readFile(await download.path(), "utf8");
  expect(svg).toContain("total");
  expect(svg).not.toContain("data-source-selected");
  expect(svg).not.toContain('role="button"');

  await replaceCode(page, code, "if x\n    print(x)\n");
  await expect(staleBanner(page)).toBeVisible();
  await expect(chart.getByRole("button", { name: /^Строк[аи] \d+/ })).toHaveCount(0);
});
