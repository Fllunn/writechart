import { expect, test } from "@playwright/test";
import { chartOf, chooseExample, chooseLanguage, waitForChart } from "./support/page";

for (const language of ["python", "cpp", "csharp", "pascal"] as const) {
  test(`${language}: комментарий к площади и два листа последовательного вывода`, async ({
    page,
  }) => {
    await page.goto("/");
    await waitForChart(page);
    if (language !== "python") await chooseLanguage(page, language);
    const chart = chartOf(page);
    await chooseExample(page, "Площадь квадрата");
    await expect(chart).toContainText("Площадь квадрата");
    await chooseExample(page, "Последовательный вывод чисел");
    await expect(chart.getByTestId("flowchart-sheet")).toHaveCount(2);
    await expect(chart).toContainText("100");
  });
}
