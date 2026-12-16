import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function downloadFile(page: Page, button: Locator) {
  const started = page.waitForEvent("download");
  await button.click();
  return readFile(await (await started).path());
}

test("набор оформления сохраняется, а ГОСТ возвращает стандартные подписи", async ({ page }) => {
  await page.goto("/");
  const chart = page.getByRole("figure", { name: "Блок-схема" });
  await expect(chart.getByText("Конец", { exact: true })).toBeVisible();
  await page.getByText("Оформление схемы", { exact: true }).press("Enter");
  const preset = page.getByLabel("Набор оформления");
  await expect(preset).toHaveValue("gost");
  await preset.selectOption("custom");
  await expect(preset).toHaveValue("custom");
  await page.getByLabel("Начальный блок").fill("Старт");
  await page.getByLabel("Конечный блок").pressSequentially("Стоп");
  await page.getByLabel("Стрелки").selectOption("all");
  await page.getByLabel("Подписи ветвей").selectOption("signs");
  await expect(chart.getByText("Старт", { exact: true })).toBeVisible();
  await expect(chart.getByText("Стоп", { exact: true })).toBeVisible();
  await expect(chart.getByText("+", { exact: true }).first()).toBeVisible();
  await preset.selectOption("gost");
  await expect(chart.getByText("Конец", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByText("Оформление схемы", { exact: true }).click();
  await expect(preset).toHaveValue("gost");
  await preset.selectOption("custom");
  await expect(page.getByLabel("Стрелки")).toHaveValue("all");
  await expect(page.getByLabel("Подписи ветвей")).toHaveValue("signs");
  await expect(chart.getByText("Стоп", { exact: true })).toBeVisible();
});

test("SVG, PNG и draw.io используют оформление одного предпросмотра", async ({ page }) => {
  await page.goto("/");
  const chart = page.getByRole("figure", { name: "Блок-схема" });
  const sheets = chart.getByTestId("flowchart-sheet");
  await page
    .getByRole("textbox", { name: "Код программы" })
    .fill(Array.from({ length: 180 }, (_, i) => `x${i} = ${i}`).join("\n"));
  await expect(sheets.nth(1)).toBeAttached();
  const png = chart.getByRole("button", { name: "Скачать PNG, лист 1", exact: true });
  const svg = chart.getByRole("button", { name: "Скачать SVG, лист 1", exact: true });
  const gostPng = await downloadFile(page, png);
  await page.getByText("Оформление схемы", { exact: true }).click();
  await page.getByLabel("Набор оформления").selectOption("custom");
  await page.getByLabel("Начальный блок").fill("Старт");
  await page.getByLabel("Стрелки").selectOption("all");
  await expect(chart.getByText("Старт", { exact: true })).toBeAttached();
  const customPng = await downloadFile(page, png);
  expect(customPng.equals(gostPng)).toBe(false);
  const exportedSvg = (await downloadFile(page, svg)).toString();
  expect(exportedSvg).toContain(">Старт</text>");
  const drawio = (
    await downloadFile(page, chart.getByRole("button", { name: "Скачать .drawio" }))
  ).toString();
  expect(drawio).toContain("Старт");
  expect(drawio.match(/<diagram\s/g)).toHaveLength(await sheets.count());
});
