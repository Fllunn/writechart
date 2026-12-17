import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { codeText } from "./support/code-editor";

const program = [
  "import math",
  "result = math.sqrt(pow(x, 2) + pow(y, 2)) + math.log(long_result, a + b) + math.ceil(first_value) + math.floor(second_value) + math.cbrt(third_value)",
  'print("sqrt(x)", abs(x))',
].join("\n");

async function mathFontLoaded(page: Page) {
  return page.evaluate(async () => {
    const faces = await document.fonts.load('14px "Noto Sans Math"', "√∛⌈⌉⌊⌋");
    return faces.some((face) => face.status === "loaded");
  });
}

async function downloadFile(page: Page, button: Locator, path: string) {
  const started = page.waitForEvent("download");
  await button.click();
  await (await started).saveAs(path);
}

async function formulaRegions(svg: Page) {
  const formula = svg.locator("svg text").filter({ hasText: "result =" });
  return formula.evaluate((element: SVGTextElement) => {
    const view = element.ownerSVGElement?.viewBox.baseVal;
    if (!view) throw new Error("У листа нет viewBox");
    const signs = [0, (element.textContent ?? "").indexOf("√")];
    return signs.map((index) => {
      const bounds = element.getExtentOfChar(index);
      return {
        left: (bounds.x - view.x) / view.width,
        top: (bounds.y - view.y) / view.height,
        right: (bounds.x + bounds.width - view.x) / view.width,
        bottom: (bounds.y + bounds.height - view.y) / view.height,
      };
    });
  });
}

async function marksInPng(
  page: Page,
  path: string,
  regions: Awaited<ReturnType<typeof formulaRegions>>,
) {
  const data = (await readFile(path)).toString("base64");
  return page.evaluate(
    async ({ data, regions }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Не удалось создать холст");
      context.drawImage(image, 0, 0);
      return regions.map(({ left, top, right, bottom }) => {
        const x = Math.floor(left * canvas.width);
        const y = Math.floor(top * canvas.height);
        const width = Math.ceil(right * canvas.width) - x;
        const height = Math.ceil(bottom * canvas.height) - y;
        const rgba = context.getImageData(x, y, width, height).data;
        return rgba.some((channel, index) => index % 4 === 0 && channel < 128);
      });
    },
    { data, regions },
  );
}

test("формула с индексами читается в предпросмотре, SVG, PNG и draw.io", async ({
  page,
  browser,
}, testInfo) => {
  await page.goto("/");
  const chart = page.getByRole("figure", { name: "Блок-схема" });
  const code = page.getByRole("textbox", { name: "Код программы" });
  await page.getByRole("checkbox", { name: "Разбивать на листы" }).uncheck();
  await code.fill(program);
  const formula = chart.locator("svg g[data-block-id]").filter({ hasText: "result =" });
  await expect(formula).toBeVisible();
  await expect(formula).toContainText("√(");
  await expect(formula).toContainText("∛");
  await expect(formula.locator('tspan[baseline-shift="sub"]')).toHaveText("a + b");
  await expect(formula.locator('tspan[baseline-shift="super"]')).toHaveText(["2", "2"]);
  expect(await formula.locator("text").count()).toBeGreaterThan(1);
  expect(await mathFontLoaded(page)).toBe(true);
  await expect.poll(() => codeText(code)).toBe(program);

  const svgPath = testInfo.outputPath("formula.svg");
  const pngPath = testInfo.outputPath("formula.png");
  const drawioPath = testInfo.outputPath("formula.drawio");
  await downloadFile(page, chart.getByRole("button", { name: "Скачать SVG" }), svgPath);
  await downloadFile(page, chart.getByRole("button", { name: "Скачать PNG" }), pngPath);
  await downloadFile(page, chart.getByRole("button", { name: "Скачать .drawio" }), drawioPath);

  const drawio = await readFile(drawioPath, "utf8");
  const label = await page.evaluate((source) => {
    const xml = new DOMParser().parseFromString(source, "application/xml");
    const cells = Array.from(xml.querySelectorAll('mxCell[vertex="1"]'));
    return cells.map((cell) => cell.getAttribute("value") ?? "").find((text) => text.includes("√"));
  }, drawio);
  expect(label).toContain("<sup");
  expect(label).toContain(">a + b</sub>");
  expect(label).toContain("<br>");

  const offline = await browser.newContext({ offline: true });
  try {
    const standalone = await offline.newPage();
    await standalone.goto(pathToFileURL(svgPath).href);
    await expect(standalone.locator('svg tspan[baseline-shift="sub"]')).toHaveText("a + b");
    expect(await mathFontLoaded(standalone)).toBe(true);
    const regions = await formulaRegions(standalone);
    const pngPage = await offline.newPage();
    const marks = await marksInPng(pngPage, pngPath, regions);
    expect(marks).toEqual([true, true]);
  } finally {
    await offline.close();
  }
});
