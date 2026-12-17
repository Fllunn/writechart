import { expect, test, type Page } from "@playwright/test";
import { codeField, codeScrollTop, codeText, copiedCode } from "./support/code-editor";

const chartOf = (page: Page) => page.getByRole("figure", { name: "Блок-схема" });
const selectedBlock = (page: Page) => chartOf(page).locator("[data-source-selected]");
const activeLineNumber = (page: Page) => page.locator(".cm-activeLineGutter");

/** Курсор в начало строки `line` (с 1) клавиатурой. */
async function caretToLine(page: Page, line: number) {
  const code = codeField(page);
  await code.press("Control+Home");
  for (let i = 1; i < line; i += 1) await code.press("ArrowDown");
}

test("отмена и повтор правки перестраивают схему", async ({ page }) => {
  await page.goto("/");
  const code = codeField(page);
  const chart = chartOf(page);
  await code.fill("s = 1\nn = 2\nprint(s)");
  await expect(chart.getByText("Вывод: s", { exact: true })).toBeVisible();
  await code.press("Control+End");
  await code.press("ArrowLeft");
  await code.pressSequentially(", n");
  await expect(chart.getByText("Вывод: s, n", { exact: true })).toBeVisible();

  await code.press("Control+z");
  await expect.poll(() => codeText(code)).toBe("s = 1\nn = 2\nprint(s)");
  await expect(chart.getByText("Вывод: s", { exact: true })).toBeVisible();
  await code.press("Control+Shift+z");
  await expect.poll(() => codeText(code)).toBe("s = 1\nn = 2\nprint(s, n)");
  await expect(chart.getByText("Вывод: s, n", { exact: true })).toBeVisible();
  await code.press("Control+z");
  await code.press("Control+y");
  await expect.poll(() => codeText(code)).toBe("s = 1\nn = 2\nprint(s, n)");
});

test("Escape, затем Tab выводит фокус из поля без правки текста", async ({ page }) => {
  await page.goto("/");
  const code = codeField(page);
  const before = await codeText(code);
  await code.click();
  await code.press("Escape");
  await code.press("Tab");
  await expect(code).not.toBeFocused();
  await expect.poll(() => codeText(code)).toBe(before);
});

test("возврат к языку возвращает его курсор, прокрутку и историю", async ({ page }) => {
  await page.goto("/");
  const code = codeField(page);
  const language = page.getByRole("combobox", { name: "Язык" });
  await code.fill(Array.from({ length: 80 }, (_, i) => `x${i} = ${i}`).join("\n"));
  await caretToLine(page, 7);
  await code.press("End");
  await code.pressSequentially("0");
  await page.locator(".cm-scroller").evaluate((node) => {
    node.scrollTop = 300;
  });
  await expect.poll(() => codeScrollTop(page)).toBeGreaterThan(250);
  const scrolled = await codeScrollTop(page);

  await language.selectOption("cpp");
  await code.click();
  await code.press("Control+End");
  await code.pressSequentially("\n// c");
  await expect.poll(() => codeText(code)).toContain("// c");

  await language.selectOption("python");
  await expect.poll(() => codeScrollTop(page)).toBeCloseTo(scrolled, -1);
  await expect(activeLineNumber(page)).toHaveText("7");
  await code.focus();
  await code.press("Control+z");
  await page.locator(".cm-scroller").evaluate((node) => {
    node.scrollTop = 0;
  });
  await expect.poll(() => codeText(code)).toContain("x6 = 6\nx7 = 7");
  await language.selectOption("cpp");
  await expect.poll(() => codeText(code)).toContain("// c");
});

test("загрузку шаблона отменяет один Ctrl+Z, схема строится по прежнему коду", async ({ page }) => {
  await page.goto("/");
  const code = codeField(page);
  const chart = chartOf(page);
  await code.fill("x = 5");
  await expect(chart.getByText("x = 5", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Загрузить шаблон" }).selectOption("loop");
  await expect.poll(() => codeText(code)).toContain("total = 0");
  await expect(chart.getByText("x = 5", { exact: true })).toBeHidden();
  await code.focus();
  await code.press("Control+z");
  await expect.poll(() => codeText(code)).toBe("x = 5");
  await expect(chart.getByText("x = 5", { exact: true })).toBeVisible();
});

test("курсор на else, на комментарии и на пустой строке", async ({ page }) => {
  await page.goto("/");
  const code = codeField(page);
  await code.fill(
    "# ввод числа\nn = int(input())\n\nif n > 0:\n    print(n)\nelse:\n    print(-n)",
  );
  await expect(chartOf(page).getByText("Вывод: n", { exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Показывать комментарии" })).not.toBeChecked();

  await caretToLine(page, 6);
  await expect(selectedBlock(page)).toHaveAttribute("aria-label", /^Строка 4:/);
  await caretToLine(page, 1);
  await expect(selectedBlock(page)).toHaveAttribute("aria-label", /^Строка 2:/);
  await expect(code).toBeFocused();
  await caretToLine(page, 3);
  await expect(selectedBlock(page)).toHaveCount(0);
});

test("настройки прежней версии переносятся в новую запись", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("writechart:settings") !== null) return;
    localStorage.setItem("writechart:show-comments", "true");
    localStorage.setItem("writechart:split-sheets", "false");
    localStorage.setItem(
      "writechart:flowchart-appearance",
      JSON.stringify({
        preset: "custom",
        custom: { arrows: "gost", branchLabels: "lowercase", startLabel: "", endLabel: "Стоп" },
      }),
    );
  });
  await page.goto("/");
  await expect(page.getByRole("checkbox", { name: "Показывать комментарии" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Разбивать на листы" })).not.toBeChecked();
  await expect(chartOf(page).getByText("Стоп", { exact: true })).toBeVisible();
  const stored = await page.evaluate(() => ({
    settings: localStorage.getItem("writechart:settings"),
    legacy: localStorage.getItem("writechart:show-comments"),
  }));
  expect(JSON.parse(stored.settings ?? "{}")).toMatchObject({
    version: 1,
    settings: { comments: true, splitSheets: false, appearance: { preset: "custom" } },
  });
  expect(stored.legacy).toBe("true");
});

test.describe("длинный ввод", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("набор 500 строк Python: текст в поле совпадает с набранным, схема построена", async ({
    page,
  }) => {
    // Каждое нажатие пересобирает схему, время растёт с длиной кода: короткие строки.
    test.setTimeout(300_000);
    await page.goto("/");
    const code = codeField(page);
    const typed = Array.from({ length: 500 }, (_, i) => `x=${i}`).join("\n");
    await code.click();
    await code.press("Control+a");
    await code.press("Delete");
    await page.keyboard.type(typed);
    expect(await copiedCode(page, code)).toBe(typed);
    await expect(chartOf(page).getByText("x = 499", { exact: true })).toBeAttached({
      timeout: 30_000,
    });
  });
});
