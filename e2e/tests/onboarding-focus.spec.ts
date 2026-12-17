import { test, expect } from "@playwright/test";

test("на узком экране подсказка оставляет всю схему видимой", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "Начать обучение" }).click();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Далее" }).click();
  const chart = page.locator("#chart-pane");
  await expect(chart).toBeVisible();
  const bounds = (await chart.boundingBox())!;
  const card = (await page.getByRole("region", { name: "Обучение" }).boundingBox())!;
  expect(card.y).toBeGreaterThan(bounds.y + bounds.height);
  expect(card.y + card.height).toBeLessThanOrEqual(812);
  await page.getByRole("button", { name: "Далее" }).click();
  await expect(page.locator(".tour-bubble")).toHaveAttribute("data-side", "above");
});

test("карточка указывает на центр цели и оставляет видимой всю область схемы", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Экспорт" })).toBeEnabled();
  await page.getByRole("button", { name: "Начать обучение" }).click();
  const card = page.getByRole("region", { name: "Обучение" });
  const frame = page.getByTestId("tour-frame");
  const editor = page.locator('[data-tour-target="code"]');
  await expect
    .poll(async () => (await card.boundingBox())?.y)
    .toBe((await editor.boundingBox())?.y);
  const sides = ["right", "right", "right", "left", "left", "left", "left", "left", "below"];
  for (const [index, side] of sides.entries()) {
    const wrapper = page.locator(".tour-bubble").filter({ has: card });
    await expect(wrapper).toBeVisible();
    if (index === 6) {
      await expect(page.getByRole("dialog", { name: "Настройки" })).toBeVisible();
      await expect(page.locator('[data-slot="dialog-overlay"]')).toHaveCSS(
        "background-color",
        "rgba(15, 23, 42, 0.35)",
      );
    } else {
      await expect(wrapper).toHaveAttribute("data-side", side);
      await expect(frame).toHaveCSS("box-shadow", /0\.35/);
    }
    if (index === 4) {
      const zoom = (await page.locator('[data-tour-target="zoom"]').boundingBox())!;
      const box = (await card.boundingBox())!;
      expect(box.x + box.width).toBeLessThan(zoom.x);
    }
    if (index === 3 || index === 5) {
      await expect
        .poll(() => frame.boundingBox())
        .toEqual(await page.locator("#chart-pane").boundingBox());
      const bounds = (await frame.boundingBox())!;
      const box = (await card.boundingBox())!;
      expect(box.x + box.width).toBeLessThan(bounds.x);
      expect(Math.abs(box.y + box.height / 2 - bounds.y - bounds.height / 2)).toBeLessThan(1);
    }
    if (index < 8) await card.getByRole("button", { name: "Далее" }).click();
  }
});

test("обучение: Tab связывает меню языка и карточку, Escape закрывает только меню", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Начать обучение" }).press("Enter");
  const next = page.getByRole("button", { name: "Далее" });
  await expect(next).toBeFocused();
  await page.keyboard.press("Space");
  const menu = page.getByRole("menu", { name: "Выбор языка" });
  await expect(menu).toBeVisible();
  await menu.evaluate(async (element) => {
    await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
  });
  const bounds = await menu.boundingBox();
  expect(bounds).not.toBeNull();
  await expect.poll(() => page.getByTestId("tour-frame").boundingBox()).toEqual(bounds);
  const close = page.getByRole("button", { name: "Закрыть обучение" });
  await close.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(close).toBeVisible();
  await close.press("Enter");
  await expect(page.getByRole("button", { name: "Справка" })).toBeFocused();
});

test("обучение: управление внутри настроек и восстановление фокуса", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Начать обучение" }).click();
  for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "Далее" }).click();
  const dialog = page.getByRole("dialog", { name: "Настройки" });
  const next = dialog.getByRole("button", { name: "Далее" });
  await expect(next).toBeVisible();
  await next.focus();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("switch").first()).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(next).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Закрыть обучение" }).press("Space");
  await expect(page.getByRole("button", { name: "Справка" })).toBeFocused();
});
