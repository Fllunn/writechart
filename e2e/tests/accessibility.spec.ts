// axe без нарушений в главных состояниях страницы (design, решение 12).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { codeOf, waitForChart } from "./support/page";

async function violations(page: Page) {
  const { violations: found } = await new AxeBuilder({ page }).analyze();
  return found.map(
    ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(" ")).join(", ")}`,
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForChart(page);
});

test("открытие", async ({ page }) => {
  expect(await violations(page)).toEqual([]);
});

test("ошибка в коде", async ({ page }) => {
  await codeOf(page).fill("while x\n    y = 1");
  await expect(page.getByText("Схема от предыдущей версии кода")).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test("меню экспорта", async ({ page }) => {
  await page.getByRole("button", { name: "Экспорт" }).click();
  await expect(page.getByRole("menu", { name: "Экспорт схемы" })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test("настройки", async ({ page }) => {
  await page.getByRole("button", { name: "Настройки" }).click();
  await expect(page.getByRole("dialog", { name: "Настройки" })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test("справка", async ({ page }) => {
  await page.getByRole("button", { name: "Справка" }).click();
  await expect(page.getByRole("dialog", { name: "Работа с Writechart" })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test.describe("телефон", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("вкладка «Код» и вкладка «Схема»", async ({ page }) => {
    expect(await violations(page)).toEqual([]);
    await page.getByRole("tab", { name: "Схема" }).click();
    expect(await violations(page)).toEqual([]);
  });
});
