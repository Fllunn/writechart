import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

const drawioName = "writechart.drawio";

async function downloadDrawio(page: Page, button: Locator) {
  const started = page.waitForEvent("download");
  await button.click();
  const download = await started;
  expect(download.suggestedFilename()).toBe(drawioName);
  return download;
}

async function inspectDrawio(page: Page, xml: string) {
  return page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, "application/xml");
    const diagrams = Array.from(doc.querySelectorAll("mxfile > diagram"), (diagram) => {
      const cells = Array.from(diagram.querySelectorAll("mxGraphModel > root > mxCell"));
      const labels = cells.map((cell) => cell.getAttribute("value") ?? "").join("\n");
      return {
        blocks: cells.filter((cell) => cell.getAttribute("vertex") === "1").length,
        edges: cells.filter((cell) => cell.getAttribute("edge") === "1").length,
        joined: cells.some((cell) => cell.hasAttribute("source") && cell.hasAttribute("target")),
        orderedSteps: labels.match(/\bx\d+ = \d+/g) ?? [],
        labels,
      };
    });
    return { valid: doc.documentElement.tagName === "mxfile", diagrams };
  }, xml);
}

test("draw.io скачивает актуальную схему одной страницей без разбиения", async ({ page }) => {
  await page.goto("/");
  const chart = page.getByRole("figure", { name: "Блок-схема" });
  const button = chart.getByRole("button", { name: "Скачать .drawio" });
  const code = page.getByRole("textbox", { name: "Код программы" });
  await page.getByRole("checkbox", { name: "Разбивать на листы" }).uncheck();
  await expect(button).toBeEnabled();
  await code.fill("if x\n    print(x)\n");
  await expect(chart.getByText("схема устарела")).toBeVisible();
  await expect(button).toBeDisabled();

  await code.fill("x = 2\nif x > 0:\n    print(x)\n");
  await expect(chart.getByText("x = 2", { exact: true })).toBeVisible();
  await expect(button).toBeEnabled();

  const download = await downloadDrawio(page, button);
  const parsed = await inspectDrawio(page, await readFile(await download.path(), "utf8"));
  expect(parsed.valid).toBe(true);
  expect(parsed.diagrams).toHaveLength(1);
  expect(parsed.diagrams[0]).toMatchObject({ joined: true });
  expect(parsed.diagrams[0]?.blocks).toBeGreaterThan(2);
  expect(parsed.diagrams[0]?.edges).toBeGreaterThan(0);
  expect(parsed.diagrams[0]?.labels).toContain("x = 2");
});

test("draw.io сохраняет все листы предпросмотра в их порядке", async ({ page }, testInfo) => {
  await page.goto("/");
  const chart = page.getByRole("figure", { name: "Блок-схема" });
  const sheets = chart.getByTestId("flowchart-sheet");
  const button = chart.getByRole("button", { name: "Скачать .drawio" });
  await page.getByRole("checkbox", { name: "Разбивать на листы" }).check();
  await page.getByRole("checkbox", { name: "Показывать комментарии" }).check();
  await page
    .getByRole("textbox", { name: "Код программы" })
    .fill(
      [
        "x = 1  # начальное значение",
        "if x > 0:",
        "    x += 2",
        "else:",
        "    x -= 1",
        "while x < 5:",
        "    x += 1",
        ...Array.from({ length: 90 }, (_, i) => `x${i} = ${i}`),
        "print(x)",
      ].join("\n"),
    );
  await expect(chart.getByText("Лист 2", { exact: true })).toBeVisible();
  await expect(chart.getByText("x89 = 89", { exact: true })).toBeAttached();
  await expect(button).toHaveCount(1);

  const expected = await sheets.evaluateAll((elements) =>
    elements.map((element) =>
      Array.from(element.querySelectorAll("svg text"), (text) => text.textContent ?? "").filter(
        (text) => /^x\d+ = \d+$/.test(text),
      ),
    ),
  );
  const download = await downloadDrawio(page, button);
  const path = testInfo.outputPath(drawioName);
  await download.saveAs(path);
  const parsed = await inspectDrawio(page, await readFile(path, "utf8"));
  expect(parsed.valid).toBe(true);
  expect(parsed.diagrams).toHaveLength(expected.length);
  expect(parsed.diagrams.map((diagram) => diagram.orderedSteps)).toEqual(expected);
  expect(parsed.diagrams[0]?.labels).toContain("начальное значение");
});
