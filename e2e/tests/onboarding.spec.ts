import { test, expect, type Page } from "@playwright/test";
import {
  codeOf,
  staleBanner,
  expectSetting,
  waitForChart,
  settingSwitch,
  closeSettings,
} from "./support/page";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const next = (page: Page) => button(page, "Далее").click();
async function go(page: Page, count: number) {
  for (let i = 0; i < count; i++) await next(page);
}
async function fromHelp(page: Page, label = "Пройти обучение") {
  await button(page, "Справка").click();
  await button(page, label).click();
}
test("после демонстрации возвращается исходный вид, сохраняются настройки", async ({ page }) => {
  await page.goto("/");
  await waitForChart(page);
  await codeOf(page).fill("if x\n    print(x)");
  await expect(staleBanner(page)).toBeVisible();
  await button(page, "Увеличить").click();
  const scale = page.getByRole("button", { name: /^Масштаб \d/ });
  const before = await scale.innerText();
  const viewport = page.getByRole("region", { name: "Область просмотра схемы" });
  await viewport.evaluate((el) => {
    el.scrollTop = 70;
  });
  const pos = await viewport.evaluate((el) => el.scrollTop);
  await fromHelp(page);
  await expect(page.getByText(/Ваш код останется/)).toBeVisible();
  await go(page, 4);
  await button(page, "Увеличить").click();
  await expect(page.getByText("6/8", { exact: true })).toBeVisible();
  await next(page);
  const grid = await settingSwitch(page, "Сетка");
  const enabled = (await grid.getAttribute("aria-checked")) === "true";
  await grid.click();
  const split = await settingSwitch(page, "Разбивать схему на листы");
  const divided = (await split.getAttribute("aria-checked")) === "true";
  await split.click();
  await page.getByText("Свой", { exact: true }).click();
  await button(page, "Закрыть обучение").click();
  await expect(staleBanner(page)).toBeVisible();
  await expect(codeOf(page)).toContainText("print(x)");
  await expect(scale).toHaveText(before);
  await expect.poll(() => viewport.evaluate((el) => el.scrollTop)).toBe(pos);
  await expectSetting(page, "Сетка", !enabled);
  await expectSetting(page, "Разбивать схему на листы", !divided);
  await button(page, "Настройки").click();
  await expect(page.getByText("Стрелки", { exact: true })).toBeVisible();
  await closeSettings(page);
});
const stepAt = (page: Page, n: number) =>
  expect(page.getByText(n + "/8", { exact: true })).toBeVisible();
async function begin(page: Page) {
  await page.goto("/");
  await waitForChart(page);
  await button(page, "Начать обучение").click();
}
const linked = (page: Page) => page.locator('#chart-pane [data-block-id][role="button"]').first();
test("к схеме вручную, серия масштабирования, Вписать и переход к строкам", async ({ page }) => {
  await begin(page);
  await go(page, 3);
  await button(page, "Увеличить").click();
  await stepAt(page, 4);
  await next(page);
  const canvas = page.locator("[data-flowchart-viewport]");
  await expect(canvas).not.toHaveAttribute("inert");
  for (let i = 0; i < 3; i++) await canvas.dispatchEvent("wheel", { ctrlKey: true, deltaY: -10 });
  await stepAt(page, 6);
  await button(page, "Назад").click();
  await button(page, "Вписать").click();
  await stepAt(page, 6);
  await page.getByText("Начало", { exact: true }).click();
  await stepAt(page, 6);
  await linked(page).click();
  await stepAt(page, 7);
});
test("настройки видны, Назад возвращает к связи, закрытие открывает экспорт", async ({ page }) => {
  await begin(page);
  const settings = () => page.evaluate(() => localStorage.getItem("writechart:settings"));
  const before = await settings();
  await go(page, 6);
  await expect(await settingSwitch(page, "Разбивать схему на листы")).toBeInViewport();
  await expect(page.getByText("По ГОСТ", { exact: true })).toBeInViewport();
  await button(page, "Назад").click();
  await stepAt(page, 6);
  await next(page);
  await closeSettings(page);
  await stepAt(page, 8);
  await expect(page.getByRole("menu", { name: "Экспорт схемы" })).toBeVisible();
  expect(await settings()).toBe(before);
});
async function finished(page: Page) {
  await expect(page.getByText("Обучение завершено")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(() => page.getByTestId("tour-frame").boundingBox())
    .toEqual(await button(page, "Справка").boundingBox());
  await button(page, "Готово").click();
}
test("из демонстрации скачивается настоящая схема SVG", async ({ page }) => {
  await page.goto("/");
  await waitForChart(page);
  await codeOf(page).fill("");
  await fromHelp(page);
  await expect(page.getByText("На время обучения открыт пример кода.")).toBeVisible();
  await go(page, 7);
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /^SVG/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.svg$/);
  expect(await file.failure()).toBeNull();
  await finished(page);
  await expect(codeOf(page)).toHaveText("");
  await expect(button(page, "Справка")).toBeFocused();
});
test("восемь шагов вручную, завершение без скачивания и повтор", async ({ page }) => {
  const downloads: string[] = [];
  page.on("download", (file) => downloads.push(file.suggestedFilename()));
  await begin(page);
  for (let i = 1; i <= 8; i++) {
    await stepAt(page, i);
    await next(page);
  }
  await finished(page);
  expect(downloads).toEqual([]);
  await page.reload();
  await waitForChart(page);
  await expect(page.getByRole("complementary")).toHaveCount(0);
  await fromHelp(page, "Пройти обучение заново");
  await stepAt(page, 1);
});
test("отказ, перезагрузка во время тура и явная пауза", async ({ page }) => {
  await page.goto("/");
  await button(page, "Закрыть приглашение").click();
  await page.reload();
  await waitForChart(page);
  await expect(page.getByRole("complementary")).toHaveCount(0);
  await fromHelp(page);
  await go(page, 2);
  await stepAt(page, 3);
  await page.reload();
  await button(page, "Продолжить обучение").click();
  await stepAt(page, 3);
  await button(page, "Закрыть обучение").click();
  await page.reload();
  await waitForChart(page);
  await expect(page.getByRole("complementary")).toHaveCount(0);
  await fromHelp(page, "Продолжить обучение");
  await stepAt(page, 3);
});
test("интерактивное прохождение с выбором языка и примера", async ({ page }) => {
  await begin(page);
  await next(page);
  await page.getByRole("menuitem", { name: /Pascal/ }).click();
  await stepAt(page, 3);
  await page.getByRole("menuitem", { name: "Сумма чётных чисел", exact: true }).click();
  await stepAt(page, 4);
  await waitForChart(page);
  await next(page);
  await button(page, "Вписать").click();
  await stepAt(page, 6);
  await linked(page).click();
  await stepAt(page, 7);
  await closeSettings(page);
  await stepAt(page, 8);
  await next(page);
  await finished(page);
});
async function visibleTarget(page: Page) {
  const frame = page.getByTestId("tour-frame");
  const card = page.getByRole("region", { name: "Обучение" });
  await expect(card).toBeInViewport({ ratio: 0.99 });
  await expect(frame).toBeInViewport({ ratio: 0.99 });
  await expect
    .poll(async () => {
      const a = (await frame.boundingBox())!;
      const b = (await card.boundingBox())!;
      return (
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y
      );
    })
    .toBe(true);
}
test("изменение ширины 760 и 761, после крестика возвращается Схема", async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 812 });
  await page.goto("/");
  await waitForChart(page);
  await page.getByRole("tab", { name: "Схема" }).click();
  await button(page, "Начать обучение").click();
  await expect(page.locator("#code-pane")).toBeVisible();
  await visibleTarget(page);
  await page.setViewportSize({ width: 761, height: 812 });
  await expect(page.locator("#chart-pane")).toBeVisible();
  await visibleTarget(page);
  await page.setViewportSize({ width: 760, height: 812 });
  await expect(page.locator("#chart-pane")).toBeHidden();
  await button(page, "Закрыть обучение").click();
  await expect(page.getByRole("tab", { name: "Схема" })).toHaveAttribute("aria-selected", "true");
});
test("телефон, все шаги, показ в коде и возврат на вкладку Код", async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 720 });
  await begin(page);
  for (let i = 1; i <= 5; i++) {
    await stepAt(page, i);
    await visibleTarget(page);
    if (i === 5)
      await expect(page.getByRole("region", { name: "Обучение" })).not.toContainText("Ctrl");
    await next(page);
  }
  await stepAt(page, 6);
  await visibleTarget(page);
  await linked(page).click();
  await stepAt(page, 6);
  await expect(page.locator("#code-pane")).toBeHidden();
  await button(page, "Показать в коде").click();
  await expect(page.locator("#code-pane")).toBeVisible();
  await stepAt(page, 7);
  await expect(await settingSwitch(page, "Разбивать схему на листы")).toBeInViewport();
  await expect(page.getByText("По ГОСТ", { exact: true })).toBeInViewport();
  await next(page);
  await stepAt(page, 8);
  await visibleTarget(page);
  await next(page);
  await finished(page);
  await expect(page.getByRole("tab", { name: "Код" })).toHaveAttribute("aria-selected", "true");
});
test("клавиатура, Escape и Tab в редакторе, названия шагов и возврат фокуса", async ({ page }) => {
  await page.goto("/");
  await waitForChart(page);
  await button(page, "Начать обучение").press("Enter");
  const press = (key: string) => page.keyboard.press(key);
  const forward = button(page, "Далее");
  await expect(forward).toBeFocused();
  await button(page, "Настройки").evaluate((el) => el.focus());
  await expect(forward).toBeFocused();
  await press("Shift+Tab");
  await expect(button(page, "Закрыть обучение")).toBeFocused();
  await press("Shift+Tab");
  await expect(codeOf(page)).toBeFocused();
  await press("Escape");
  await press("Tab");
  await expect(button(page, "Закрыть обучение")).toBeFocused();
  await press("Tab");
  for (let i = 1; i <= 8; i++) {
    await stepAt(page, i);
    await expect(forward).toHaveAccessibleDescription(new RegExp("Шаг " + i + " из 8"));
    for (let j = 0; j < 12 && !(await forward.evaluate((el) => document.activeElement === el)); j++)
      await press("Tab");
    await expect(forward).toBeFocused();
    await press(i % 2 ? "Enter" : "Space");
  }
  await expect(button(page, "Готово")).toBeFocused();
  await press("Enter");
  await expect(button(page, "Справка")).toBeFocused();
});
test("диалог замены примера имеет приоритет над обучением", async ({ page }) => {
  await begin(page);
  await codeOf(page).fill("x = 42");
  await go(page, 2);
  const example = page.getByRole("menuitem", { name: "Сумма чётных чисел", exact: true });
  await example.click();
  await button(page, "Отмена").click();
  await stepAt(page, 3);
  await button(page, "Примеры").click();
  await example.click();
  await button(page, "Заменить").click();
  await stepAt(page, 4);
});
test("Enter проходит весь тур и сохраняет своё действие в редакторе", async ({ page }) => {
  await begin(page);
  const enter = () => page.keyboard.press("Enter");
  const newline = async () => {
    const lines = codeOf(page).locator(".cm-line");
    const before = await lines.count();
    await codeOf(page).press("Enter");
    await expect(lines).toHaveCount(before + 1);
  };
  await newline();
  for (const key of ["Escape", "Tab", "Tab"]) await page.keyboard.press(key);
  for (let i = 1; i <= 8; i++) {
    await stepAt(page, i);
    await expect(button(page, "Далее"), `Шаг ${i}`).toBeFocused();
    await enter();
  }
  await expect(button(page, "Готово")).toBeFocused();
  await enter();
  await expect(button(page, "Справка")).toBeFocused();
  await newline();
  await expect(page.getByRole("region", { name: "Обучение" })).toHaveCount(0);
});
