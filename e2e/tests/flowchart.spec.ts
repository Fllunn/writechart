import { expect, test } from "@playwright/test";
import { codeText } from "./support/code-editor";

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

  test("Pascal строит схему в браузере и сохраняет черновик при переключении", async ({ page }) => {
    const code = page.getByRole("textbox", { name: "Код программы" });
    const language = page.getByRole("combobox", { name: "Язык" });
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    const errors = page.getByRole("list", { name: "Ошибки" });
    const python = "score = 31";
    await code.fill(python);
    await expect(chart.getByText(python, { exact: true })).toBeVisible();

    await language.selectOption("pascal");
    await expect.poll(() => codeText(code)).toMatch(/program SumEven/);
    await expect(chart.getByText("Ввод n", { exact: true })).toBeVisible();
    await expect(chart.getByText(python, { exact: true })).toBeHidden();

    const pascal = "begin\n  x := 17;\n  if x > 0 then writeln(x)\nend.";
    await code.fill(pascal);
    await expect(chart.getByText("x = 17", { exact: true })).toBeVisible();
    await expect(chart.getByText("Вывод: x", { exact: true })).toBeVisible();
    await code.fill(pascal.replace(" then", ""));
    await expect(errors).toContainText("Строка 3");
    await expect(chart.getByText("схема устарела")).toBeVisible();

    await code.fill(pascal);
    await expect(errors).toBeHidden();
    await expect(chart.getByText("схема устарела")).toBeHidden();
    await language.selectOption("python");
    await expect.poll(() => codeText(code)).toBe(python);
    await expect(chart.getByText(python, { exact: true })).toBeVisible();
    await language.selectOption("pascal");
    await expect.poll(() => codeText(code)).toBe(pascal);
    await expect(chart.getByText("Вывод: x", { exact: true })).toBeVisible();
  });

  test("C++ строит схему в браузере, показывает ошибку и сохраняет черновик", async ({ page }) => {
    const code = page.getByRole("textbox", { name: "Код программы" });
    const language = page.getByRole("combobox", { name: "Язык" });
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    const errors = page.getByRole("list", { name: "Ошибки" });

    await language.selectOption("cpp");
    await expect.poll(() => codeText(code)).toMatch(/int main\(\)/);
    await expect(chart.getByText("Ввод n", { exact: true })).toBeVisible();
    await expect(chart.getByText('Вывод "Сумма: ", s', { exact: true })).toBeVisible();

    const cpp = "int main() {\n  int x = 17;\n  if (x > 0) std::cout << x << std::endl;\n}";
    await code.fill(cpp);
    await expect(chart.getByText("int x = 17", { exact: true })).toBeVisible();
    await expect(chart.getByText("Вывод x", { exact: true })).toBeVisible();
    await code.fill(cpp.replace("17;", "17"));
    await expect(errors).toContainText("Строка 2");
    await expect(chart.getByText("схема устарела")).toBeVisible();

    await code.fill(cpp);
    await expect(errors).toBeHidden();
    await language.selectOption("python");
    await language.selectOption("cpp");
    await expect.poll(() => codeText(code)).toBe(cpp);
    await expect(chart.getByText("Вывод x", { exact: true })).toBeVisible();
  });

  test("без двоеточия схема устарела и есть сообщение со строкой; с двоеточием — снова обычная", async ({
    page,
  }) => {
    const code = page.getByRole("textbox", { name: "Код программы" });
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    await expect(chart.getByText("Начало", { exact: true })).toBeVisible();
    const sample = await codeText(code);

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

  test("расширенные конструкции Pascal и общая настройка выносных комментариев", async ({
    page,
  }) => {
    const language = page.getByRole("combobox", { name: "Язык" });
    const code = page.getByRole("textbox", { name: "Код программы" });
    const chart = page.getByRole("figure", { name: "Блок-схема" });
    const comments = page.getByRole("checkbox", { name: "Показывать комментарии" });
    await language.selectOption("pascal");
    await page.getByRole("checkbox", { name: "Разбивать на листы" }).uncheck();
    await code.fill(`program Demo;
var i, n, s: Integer;
procedure Reset;
begin s := 0 end;
function Score: Integer;
begin Score := s end;
begin
  {Начальное значение Pascal}
  Reset;
  for i := 1 to 3 do s := s + i;
  for i := 3 downto 1 do s := s - i;
  repeat ReadLn(n); s := s + n until n = 0;
  case Score() of
    0, 2: WriteLn(71);
    3..5: WriteLn(72);
    else WriteLn(73)
  end
end.`);
    await expect(chart.getByText("i от 1 до 3", { exact: true })).toBeVisible();
    await expect(chart.getByText("i от 3 вниз до 1", { exact: true })).toBeVisible();
    await expect(chart.getByText("n = 0", { exact: true })).toBeVisible();
    await expect(chart.getByText("Вывод: 73", { exact: true })).toBeVisible();
    await expect(chart.getByText("procedure Reset", { exact: true })).toBeVisible();
    await expect(chart.getByText("function Score: Integer", { exact: true })).toBeVisible();
    await expect(chart.getByText("Конец", { exact: true })).toHaveCount(3);
    await expect(page.getByRole("list", { name: "Ошибки" })).toBeHidden();
    await expect(page.getByRole("list", { name: "Предупреждения" })).toBeHidden();
    await expect(comments).not.toBeChecked();
    await expect(chart.getByText("Начальное значение Pascal")).toBeHidden();
    await comments.check();
    await expect(chart.getByText("Начальное значение Pascal")).toBeVisible();
    await language.selectOption("python");
    await expect(comments).toBeChecked();
    await language.selectOption("pascal");
    await expect(chart.getByText("Начальное значение Pascal")).toBeVisible();
    await comments.uncheck();
    await expect(chart.getByText("Начальное значение Pascal")).toBeHidden();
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
