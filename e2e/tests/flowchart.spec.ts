import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test.describe("схема на главной", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("при открытии построена схема примера", async ({ page }) => {
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    await expect(chart.getByText("Начало", { exact: true })).toBeVisible();
    await expect(chart.getByText("Конец", { exact: true })).toBeVisible();
    await expect(chart.getByText("да", { exact: true }).first()).toBeVisible();
    await expect(chart.getByText("нет", { exact: true }).first()).toBeVisible();
  });

  test("C# строит схему, выделяет ошибку, скачивает SVG и сохраняет черновики", async ({
    page,
  }) => {
    const code = page.getByRole("textbox", { name: "Код программы" });
    const language = page.getByRole("combobox", { name: "Язык" });
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    const errors = page.getByRole("list", { name: "Ошибки" });
    const line = page.getByTestId("line-numbers").getByText("2", { exact: true });
    await expect(language).toHaveValue("python");
    const pythonDraft = "draft = 19";
    await code.fill(pythonDraft);
    await expect(chart.getByText("draft = 19", { exact: true })).toBeVisible();

    const wasm = page.waitForResponse((response) =>
      /\/assets\/tree-sitter-c_sharp-[^/]+\.wasm$/.test(response.url()),
    );
    await language.selectOption("csharp");
    expect((await wasm).ok()).toBe(true);
    await expect(chart.getByText("Ввод n", { exact: true })).toBeVisible();
    await expect(chart.getByText("draft = 19", { exact: true })).toBeHidden();
    await expect(page.getByRole("combobox", { name: "Загрузить шаблон" })).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "Показывать комментарии" })).toBeDisabled();

    await page.getByRole("checkbox", { name: "Разбивать на листы" }).uncheck();
    const csharpDraft = "int n = 2;\nn += 3;\nConsole.WriteLine(n);";
    await code.fill(csharpDraft);
    await expect(chart.getByText("n += 3", { exact: true })).toBeVisible();
    await code.fill(csharpDraft.replace("n += 3;", "n += 3"));
    await expect(errors).toContainText("Строка 2: не хватает «;»");
    await expect(line).toHaveAttribute("data-error", "true");
    await expect(chart.getByText("схема устарела")).toBeVisible();
    const downloadSvg = chart.getByRole("button", { name: "Скачать SVG" });
    await expect(downloadSvg).toBeDisabled();

    await code.fill(csharpDraft);
    await expect(errors).toBeHidden();
    await expect(line).not.toHaveAttribute("data-error");
    await expect(chart.getByText("схема устарела")).toBeHidden();
    const [download] = await Promise.all([page.waitForEvent("download"), downloadSvg.click()]);
    expect(download.suggestedFilename()).toMatch(/\.svg$/);
    const svg = await readFile(await download.path(), "utf8");
    expect(svg).toContain("<svg");
    expect(svg).toContain("n += 3");

    await language.selectOption("python");
    await expect(code).toHaveValue(pythonDraft);
    await expect(chart.getByText("draft = 19", { exact: true })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Загрузить шаблон" })).toBeEnabled();
    await language.selectOption("csharp");
    await expect(code).toHaveValue(csharpDraft);
    await expect(chart.getByText("n += 3", { exact: true })).toBeVisible();
  });

  test("без двоеточия схема устарела и есть сообщение со строкой; с двоеточием — снова обычная", async ({
    page,
  }) => {
    const code = page.getByRole("textbox", { name: "Код программы" });
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    await expect(chart.getByText("Начало", { exact: true })).toBeVisible();
    const sample = await code.inputValue();

    await code.fill(sample.replace("while i <= n:", "while i <= n"));
    await expect(chart.getByText("схема устарела")).toBeVisible();
    await expect(page.getByRole("list", { name: "Ошибки" })).toContainText(
      "Строка 4: не хватает «:»",
    );
    await expect(chart.getByText("Начало", { exact: true })).toBeVisible();

    await code.fill(sample);
    await expect(chart.getByText("схема устарела")).toBeHidden();
    await expect(page.getByRole("list", { name: "Ошибки" })).toBeHidden();
  });

  test("пустое тело if оставляет последнюю удачную схему", async ({ page }) => {
    const code = page.getByRole("textbox", { name: "Код программы" });
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    await code.fill("if True:\n    x = 1");
    await expect(chart.getByText("x = 1", { exact: true })).toBeVisible();

    await code.fill("if True:");
    await expect(chart.getByText("схема устарела")).toBeVisible();
    await expect(chart.getByText("x = 1", { exact: true })).toBeVisible();
    await expect(page.getByRole("list", { name: "Ошибки" })).toContainText(
      "Строка 1: ожидается команда с отступом",
    );
  });

  test("показывает тело for и ветку else", async ({ page }) => {
    await page
      .getByRole("textbox", { name: "Код программы" })
      .fill(
        [
          "for name in names:",
          '    if name == "Маша":',
          '        print("Нашли")',
          "        break",
          "else:",
          '    print("Не нашли")',
        ].join("\n"),
      );
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    await expect(chart.getByText("name in names", { exact: true })).toBeVisible();
    await expect(chart.getByText("Вывод: «Нашли»", { exact: true })).toBeVisible();
    await expect(chart.getByText("Вывод: «Не нашли»", { exact: true })).toBeVisible();
    await expect(page.getByRole("list", { name: "Предупреждения" })).toBeHidden();
  });

  test("показывает вызов и отдельную схему подпрограммы", async ({ page }) => {
    await page
      .getByRole("textbox", { name: "Код программы" })
      .fill("def inc(x):\n    return x + 1\ny = inc(x)");
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    await expect(chart.getByText("y = inc(x)", { exact: true })).toBeVisible();
    await expect(chart.getByText("inc(x)", { exact: true })).toBeVisible();
    await expect(chart.getByText("Возврат x + 1", { exact: true })).toBeVisible();
    await expect(chart.getByText("Конец", { exact: true })).toHaveCount(2);
  });

  test("HTML в коде виден текстом и не исполняется", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    await expect(chart.getByText("Начало", { exact: true })).toBeVisible();

    await page
      .getByRole("textbox", { name: "Код программы" })
      .fill('print("<img src=x onerror=alert(1)>")');
    await expect(chart).toContainText("onerror=alert(1)>");
    await expect(chart.locator("img")).toHaveCount(0);
    await expect.poll(() => dialogs).toEqual([]);
  });

  test("галочка «Показывать комментарии» добавляет комментарий и запоминается", async ({
    page,
  }) => {
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    const toggle = page.getByRole("checkbox", { name: "Показывать комментарии" });
    await page.getByRole("textbox", { name: "Код программы" }).fill("x = 1  # начальное значение");
    await expect(chart.getByText("x = 1", { exact: true })).toBeVisible();
    await expect(toggle).not.toBeChecked();
    await expect(chart.getByText("начальное значение")).toBeHidden();

    await toggle.check();
    await expect(chart.getByText("начальное значение", { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Показывать комментарии" })).toBeChecked();
  });

  test("длинный код разбит на листы; без галочки — одна картинка, выбор запоминается", async ({
    page,
  }) => {
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    const toggle = page.getByRole("checkbox", { name: "Разбивать на листы" });
    const long = [
      `print("${"широкая строка ".repeat(5)}")`,
      ...Array.from({ length: 90 }, (_, i) => `x${i} = ${i}`),
    ].join("\n");
    await page.getByRole("textbox", { name: "Код программы" }).fill(long);
    await expect(toggle).toBeChecked();
    await expect(chart.getByText("Лист 1", { exact: true })).toBeVisible();
    await expect(chart.getByText("Лист 2", { exact: true })).toBeVisible();
    await expect(chart.getByText("А", { exact: true }).first()).toBeVisible();

    await toggle.uncheck();
    await expect(chart.getByText("Лист 1", { exact: true })).toBeHidden();
    await expect(chart.getByTestId("flowchart-sheet")).toHaveCount(1);
    await expect(chart.getByText("x89 = 89", { exact: true })).toBeAttached();

    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Разбивать на листы" })).not.toBeChecked();
  });
});
