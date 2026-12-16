import { readFile } from "node:fs/promises";
import { expect, test, type Locator } from "@playwright/test";

const selection = (code: Locator) =>
  code.evaluate((node) => {
    if (!(node instanceof HTMLTextAreaElement)) throw new Error("Ожидалось поле кода");
    return node.value.slice(node.selectionStart, node.selectionEnd);
  });

for (const language of ["Python", "Pascal", "C++", "C#"]) {
  test(`блок и код связаны для ${language}`, async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Язык").selectOption({ label: language });
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    const block = chart.getByRole("button", { name: /^Строк[аи] \d+/ }).first();
    const code = page.getByRole("textbox", { name: "Код программы" });
    await block.click();
    await expect(code).toBeFocused();
    await expect.poll(() => selection(code)).toMatch(/\S/);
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
  await code.press("Control+End");
  await expect(lastBlock).toHaveAttribute("data-source-selected", "");
  const viewport = chart.getByRole("region", { name: "Область просмотра схемы" });
  await expect.poll(() => viewport.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await expect(code).toBeFocused();
  await lastBlock.focus();
  await lastBlock.press("Enter");
  await expect.poll(() => selection(code)).toBe(finalExpression);
  await expect(code).toBeFocused();
  await expect.poll(() => code.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);

  const lastSheet = chart
    .getByTestId("flowchart-sheet")
    .filter({ has: page.getByRole("button", finalBlock) });
  const downloads = page.waitForEvent("download");
  await lastSheet.getByRole("button", { name: /Скачать SVG/ }).click();
  const svg = await readFile(await (await downloads).path(), "utf8");
  expect(svg).toContain("total");
  expect(svg).not.toContain("data-source-selected");
  expect(svg).not.toContain('role="button"');

  await code.fill("if x\n    print(x)\n");
  await expect(chart.getByText("схема устарела")).toBeVisible();
  await expect(chart.getByRole("button", { name: /^Строк[аи] \d+/ })).toHaveCount(0);
});
