// DOM-замеры ключевых размеров по прототипу при 1440, 768 и 375 px (design, решение 11).
import { expect, test } from "@playwright/test";
import { waitForChart } from "./support/page";

const widths = [
  { width: 1440, height: 900, header: 68, toolbar: 58 },
  { width: 768, height: 1024, header: 68, toolbar: 58 },
  { width: 375, height: 812, header: 58, toolbar: 52 },
] as const;

for (const size of widths) {
  test(`размеры при ${size.width} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/");
    await waitForChart(page);
    const measured = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
      return {
        header: box("header")?.height ?? 0,
        codePane: box("#code-pane")?.width ?? 0,
        chartPane: box("#chart-pane")?.width ?? 0,
        codeToolbar: box('[role="toolbar"]')?.height ?? 0,
        horizontalScroll: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    await testInfo.attach(`размеры-${size.width}`, {
      body: JSON.stringify(measured, null, 2),
      contentType: "application/json",
    });
    console.log(`[layout] ${size.width}px`, JSON.stringify(measured));
    expect(measured.header).toBeCloseTo(size.header, 0);
    expect(measured.codeToolbar).toBeCloseTo(size.toolbar, 0);
    expect(measured.horizontalScroll).toBe(false);
    if (size.width > 760) {
      expect(measured.codePane).toBeCloseTo(Math.max(340, size.width * 0.39), -1);
      expect(measured.chartPane).toBeGreaterThanOrEqual(340);
    } else {
      expect(measured.codePane).toBeCloseTo(size.width, 0);
    }
  });
}
