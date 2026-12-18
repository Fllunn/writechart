import { expect, test } from "@playwright/test";
import { chartOf, chooseExample, chooseLanguage, waitForChart } from "./support/page";

for (const language of ["python", "cpp", "csharp", "pascal"] as const) {
  test(`${language}: комментарий к площади и переход между колонками`, async ({ page }) => {
    await page.goto("/");
    await waitForChart(page);
    if (language !== "python") await chooseLanguage(page, language);
    const chart = chartOf(page);
    await chooseExample(page, "Площадь квадрата");
    await expect(chart).toContainText("Площадь квадрата");
    await chooseExample(page, "Демонстрация перехода в блок-схеме");
    await expect(chart.getByTestId("flowchart-sheet")).toHaveCount(1);
    await expect(chart).toContainText("25");
  });
}
