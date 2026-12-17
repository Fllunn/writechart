import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { closeSettings, downloadExport, type ExportFormat } from "./support/page";

async function downloadFile(page: Page, format: ExportFormat) {
  return readFile(await (await downloadExport(page, format)).path());
}

const settings = (page: Page) => page.getByRole("dialog", { name: "Настройки" });
const radio = (page: Page, name: string) =>
  settings(page).getByRole("radio", { name, exact: true });
const field = (page: Page, name: string) => settings(page).getByRole("textbox", { name });

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "Настройки" }).click();
  await expect(settings(page)).toBeVisible();
}

test("набор оформления сохраняется, а ГОСТ возвращает стандартные подписи", async ({ page }) => {
  await page.goto("/");
  const chart = page.getByRole("figure", { name: "Блок-схема" });
  await expect(chart.getByText("Конец", { exact: true })).toBeVisible();
  await openSettings(page);
  await expect(radio(page, "Строго по ГОСТ")).toBeChecked();
  await radio(page, "Свой").check();
  await expect(radio(page, "Свой")).toBeChecked();
  await field(page, "Начальный блок").fill("Старт");
  await field(page, "Конечный блок").pressSequentially("Стоп");
  await radio(page, "На всех линиях").check();
  await radio(page, "+ / −").check();
  await closeSettings(page);
  await expect(chart.getByText("Старт", { exact: true })).toBeVisible();
  await expect(chart.getByText("Стоп", { exact: true })).toBeVisible();
  await expect(chart.getByText("+", { exact: true }).first()).toBeVisible();
  await openSettings(page);
  await radio(page, "Строго по ГОСТ").check();
  await closeSettings(page);
  await expect(chart.getByText("Конец", { exact: true })).toBeVisible();
  await page.reload();
  await openSettings(page);
  await expect(radio(page, "Строго по ГОСТ")).toBeChecked();
  await radio(page, "Свой").check();
  await expect(radio(page, "На всех линиях")).toBeChecked();
  await expect(radio(page, "+ / −")).toBeChecked();
  await closeSettings(page);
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
  // Ввод оставил курсор на последней строке: схема прокручена к её листу. Переход к первому
  // листу снимает выделение, и «Экспорт» скачивает первый лист.
  await page.getByRole("button", { name: /^Лист \d+ из \d+/ }).click();
  await page.getByRole("menuitem", { name: "Лист 1", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Лист 1 из/ })).toBeVisible();
  const gostPng = await downloadFile(page, "PNG");
  await openSettings(page);
  await radio(page, "Свой").check();
  await field(page, "Начальный блок").fill("Старт");
  await radio(page, "На всех линиях").check();
  await closeSettings(page);
  await expect(chart.getByText("Старт", { exact: true })).toBeAttached();
  const customPng = await downloadFile(page, "PNG");
  expect(customPng.equals(gostPng)).toBe(false);
  const exportedSvg = (await downloadFile(page, "SVG")).toString();
  expect(exportedSvg).toContain(">Старт</text>");
  const drawio = (await downloadFile(page, "draw.io")).toString();
  expect(drawio).toContain("Старт");
  expect(drawio.match(/<diagram\s/g)).toHaveLength(await sheets.count());
});
