// Сценарии интерфейса #56: название и имена файлов, примеры, листы, холст, выделение, телефон.
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { codeText, replaceCode, selectedCode } from "./support/code-editor";
import {
  chartOf,
  waitForChart,
  chooseExample,
  codeOf,
  downloadExport,
  exportButton,
  staleBanner,
} from "./support/page";

const viewportOf = (page: Page) => page.getByRole("region", { name: "Область просмотра схемы" });
const zoomButton = (page: Page) => page.getByRole("button", { name: /^Масштаб \d+%/ });
const longCode = (lines: number) =>
  Array.from({ length: lines }, (_, i) => `x${i} = ${i}`).join("\n");

async function rename(page: Page, title: string) {
  await exportButton(page).click();
  await page.getByRole("menuitem", { name: /Переименовать/ }).click();
  const field = page.getByRole("textbox", { name: "Название схемы" });
  await field.fill(title);
  await field.press("Enter");
  await expect(page.getByRole("menuitem", { name: new RegExp(`«${title}»`) })).toBeVisible();
  await page.keyboard.press("Escape");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForChart(page);
});

test("переименование задаёт имена SVG, PNG, draw.io и кода", async ({ page }) => {
  await rename(page, "Лабораторная 3");
  for (const [format, name] of [
    ["SVG", "Лабораторная 3.svg"],
    ["PNG", "Лабораторная 3.png"],
    ["draw.io", "Лабораторная 3.drawio"],
  ] as const) {
    expect((await downloadExport(page, format)).suggestedFilename()).toBe(name);
  }
  await page.getByRole("button", { name: "Действия с кодом" }).click();
  const started = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Скачать код/ }).click();
  const code = await started;
  expect(code.suggestedFilename()).toBe("Лабораторная 3.py");
  expect(await readFile(await code.path(), "utf8")).toContain("while i <= n:");
});

test("название шаблона и вопрос о замене изменённого кода", async ({ page }) => {
  const code = codeOf(page);
  await chooseExample(page, "Большее из двух чисел");
  await expect.poll(() => codeText(code)).toContain("if a > b");
  await exportButton(page).click();
  await expect(page.getByRole("menuitem", { name: /«Большее из двух чисел»/ })).toBeVisible();
  await page.keyboard.press("Escape");

  await code.fill("x = 5");
  await chooseExample(page, "Сложение двух чисел");
  const dialog = page.getByRole("alertdialog", { name: "Заменить текущий код?" });
  await dialog.getByRole("button", { name: "Отмена" }).click();
  await expect.poll(() => codeText(code)).toBe("x = 5");
  await chooseExample(page, "Сложение двух чисел", "Заменить");
  await expect.poll(() => codeText(code)).toContain("s = a + b");
  expect((await downloadExport(page, "SVG")).suggestedFilename()).toBe("Сложение двух чисел.svg");
});

test("счётчик листов: меню переходит к листу без смены масштаба, прокрутка меняет счётчик", async ({
  page,
}) => {
  await replaceCode(page, codeOf(page), longCode(260));
  const counter = page.getByRole("button", { name: /^Лист \d+ из \d+/ });
  await expect(counter).toBeVisible();
  const total = Number((await counter.textContent())?.match(/из (\d+)/)?.[1]);
  expect(total).toBeGreaterThanOrEqual(3);
  const zoom = await zoomButton(page).textContent();
  await counter.click();
  await page.getByRole("menuitem", { name: `Лист ${total}`, exact: true }).click();
  await expect(counter).toHaveText(new RegExp(`Лист ${total} из ${total}`));
  await expect(page.getByRole("button", { name: "Следующий лист" })).toBeDisabled();
  await expect(zoomButton(page)).toHaveText(zoom ?? "");
  await viewportOf(page).evaluate((node) => {
    node.scrollTop = 0;
  });
  await expect(counter).toHaveText(new RegExp(`Лист 1 из ${total}`));
});

test("клавиши области схемы: +, 0, PgDn; Ctrl с плюсом не перехватывается", async ({ page }) => {
  await replaceCode(page, codeOf(page), longCode(200));
  await page.getByRole("button", { name: /^Лист \d+ из/ }).click();
  await page.getByRole("menuitem", { name: "Лист 1", exact: true }).click();
  const viewport = viewportOf(page);
  await viewport.focus();
  const percent = async () => Number((await zoomButton(page).textContent())?.replace(/\D/g, ""));
  const before = await percent();
  await viewport.press("+");
  await expect.poll(percent).toBe(before + 10);
  await viewport.press("-");
  await expect.poll(percent).toBe(before);
  await viewport.press("PageDown");
  await expect(page.getByRole("button", { name: /^Лист 2 из/ })).toBeVisible();
  await viewport.press("0");
  await expect.poll(percent).not.toBe(before);
  const fitted = await percent();
  const handled = await viewport.evaluate((node) => {
    const event = new KeyboardEvent("keydown", { key: "+", ctrlKey: true, cancelable: true });
    return node.dispatchEvent(event);
  });
  expect(handled).toBe(true);
  expect(await percent()).toBe(fitted);
});

test("перемещение левой кнопкой двигает полотно и не выделяет блок", async ({ page }) => {
  const viewport = viewportOf(page);
  await viewport.focus();
  for (let i = 0; i < 6; i += 1) await viewport.press("+");
  const block = chartOf(page)
    .getByRole("button", { name: /^Строк[аи] \d+/ })
    .first();
  await block.scrollIntoViewIfNeeded();
  const box = await block.boundingBox();
  if (!box) throw new Error("нет блока");
  const start = await viewport.evaluate((node) => [node.scrollLeft, node.scrollTop]);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2 - 60, { steps: 6 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(chartOf(page).locator("[data-source-selected]")).toHaveCount(0);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 80, box.y + box.height / 2 - 80, { steps: 8 });
  await page.mouse.up();
  const end = await viewport.evaluate((node) => [node.scrollLeft, node.scrollTop]);
  expect(end).not.toEqual(start);
  await expect(chartOf(page).locator("[data-source-selected]")).toHaveCount(0);
});

test("развёрнутая схема: Escape в меню масштаба закрывает меню, Escape в области сворачивает", async ({
  page,
}) => {
  const code = page.getByRole("region", { name: "Код" });
  await page.getByRole("button", { name: "Развернуть схему" }).click();
  await expect(code).toBeHidden();
  await zoomButton(page).click();
  const menu = page.getByRole("menu", { name: "Масштаб" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(code).toBeHidden();
  await viewportOf(page).focus();
  await page.keyboard.press("Escape");
  await expect(code).toBeVisible();
  await expect(page.getByRole("button", { name: "Развернуть схему" })).toBeVisible();
});

test("выделение: нет при открытии, нажатие выделяет, пустое место холста снимает", async ({
  page,
}) => {
  const chart = chartOf(page);
  const selected = chart.locator("[data-source-selected]");
  await expect(selected).toHaveCount(0);
  const block = chart.getByRole("button", { name: /^Строк[аи] \d+/ }).first();
  await block.click();
  await expect(block).toHaveAttribute("data-source-selected", "");
  await expect.poll(() => selectedCode(page)).toMatch(/\S/);
  const box = await viewportOf(page).boundingBox();
  if (!box) throw new Error("нет области");
  // Левее — разделитель областей: нажатие в стороне от края.
  await page.mouse.click(box.x + 40, box.y + 12);
  await expect(selected).toHaveCount(0);
});

test("анимация связей: следы появляются и удаляются после окончания", async ({ page }) => {
  const chart = chartOf(page);
  await chart
    .getByRole("button", { name: /^Строк[аи] \d+/ })
    .nth(2)
    .click();
  await expect(chart.locator(".flowchart-trace").first()).toBeAttached();
  await expect(chart.locator(".flowchart-trace")).toHaveCount(0, { timeout: 3000 });
});

test("ошибка: плашка, «К ошибке» ставит курсор на строку", async ({ page }) => {
  const code = codeOf(page);
  const sample = await codeText(code);
  await code.fill(sample.replace("while i <= n:", "while i <= n"));
  await expect(staleBanner(page)).toBeVisible();
  await page.getByRole("button", { name: "К ошибке" }).click();
  await expect(code).toBeFocused();
  await expect(page.getByText("Строка 4, позиция 1")).toBeVisible();
});

test.describe("телефон 375 × 812", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("вкладки, отметка ошибки, блок и «Показать в коде»", async ({ page }) => {
    const codeTab = page.getByRole("tab", { name: /^Код/ });
    const chartTab = page.getByRole("tab", { name: "Схема" });
    await expect(codeTab).toHaveAttribute("aria-selected", "true");
    for (const name of ["Справка", "Настройки", "Экспорт"]) {
      await expect(page.getByRole("button", { name })).toBeVisible();
    }
    const code = codeOf(page);
    await code.fill("x = 1\ny = 2\nz = 3");
    await chartTab.click();
    const block = chartOf(page).getByRole("button", { name: /^Строка 2/ });
    await block.click();
    await expect(block).toHaveAttribute("data-source-selected", "");
    await expect(page.getByRole("status").filter({ hasText: "Строка 2" })).toBeVisible();
    await expect(chartTab).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "Показать в коде" }).click();
    await expect(codeTab).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => selectedCode(page)).toBe("y = 2");

    await code.fill("while x\n    y = 1");
    await chartTab.click();
    await expect(page.getByRole("img", { name: "Ошибка" })).toBeVisible();
  });
});
