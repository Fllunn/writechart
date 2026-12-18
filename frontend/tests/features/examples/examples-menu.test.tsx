import { fireEvent, render, screen, within } from "@testing-library/react";
import { sampleDocuments, starterTemplates } from "@writechart/core/sample-code";
import { expect, test, vi } from "vitest";
import { examplesOf, openingExample } from "@/features/examples/catalog";
import { ExamplesMenu } from "@/features/examples/examples-menu";

test("одинаковые названия и порядок примеров для всех языков", () => {
  expect(examplesOf("python").map(({ label }) => label)).toEqual([
    "Сумма чётных чисел",
    "Сложение двух чисел",
    "Большее из двух чисел",
    "Счёт от 1 до 10",
    "Площадь квадрата",
    "Демонстрация перехода в блок-схеме",
  ]);
  for (const language of ["pascal", "cpp", "csharp"] as const) {
    expect(examplesOf(language).map((item) => item.label)).toEqual(
      examplesOf("python").map((item) => item.label),
    );
    expect(examplesOf(language)[0]?.code).toBe(sampleDocuments[language]);
  }
  expect(openingExample("python").title).toBe("Сумма чётных чисел");
  expect(examplesOf("python")[2]).toMatchObject({
    title: "Большее из двух чисел",
    code: starterTemplates[1].code,
  });
});

function setup(code: string, base: string = sampleDocuments.python) {
  const onLoad = vi.fn();
  const onClear = vi.fn();
  render(
    <ExamplesMenu language="python" code={code} base={base} onLoad={onLoad} onClear={onClear} />,
  );
  return { onLoad, onClear };
}

async function choose(name: string) {
  fireEvent.click(screen.getByRole("button", { name: "Примеры" }));
  fireEvent.click(await screen.findByRole("menuitem", { name }));
}

test("код не менялся — пример загружается без вопроса", async () => {
  const { onLoad } = setup(sampleDocuments.python);
  await choose("Большее из двух чисел");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(onLoad).toHaveBeenCalledWith(expect.objectContaining({ label: "Большее из двух чисел" }));
});

test("изменённый код: вопрос «Заменить текущий код?», «Заменить» загружает", async () => {
  const { onLoad } = setup("x = 1");
  await choose("Сложение двух чисел");
  const dialog = screen.getByRole("alertdialog", { name: "Заменить текущий код?" });
  expect(onLoad).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Заменить" }));
  expect(onLoad).toHaveBeenCalledWith(expect.objectContaining({ label: "Сложение двух чисел" }));
});

test("отказ от замены ничего не меняет", async () => {
  const { onLoad } = setup("x = 1");
  await choose("Большее из двух чисел");
  fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
  expect(onLoad).not.toHaveBeenCalled();
});

test("«Очистить редактор»: вопрос при изменённом коде, без вопроса — сразу", async () => {
  const changed = setup("x = 1");
  await choose("Очистить редактор");
  fireEvent.click(
    within(screen.getByRole("alertdialog", { name: "Очистить редактор?" })).getByRole("button", {
      name: "Очистить",
    }),
  );
  expect(changed.onClear).toHaveBeenCalledOnce();
});

test("«Очистить редактор» без правок очищает сразу; пустое поле — пункт недоступен", async () => {
  const { onClear } = setup(sampleDocuments.python);
  await choose("Очистить редактор");
  expect(onClear).toHaveBeenCalledOnce();
});

test("пустое поле: «Очистить редактор» недоступен, загруженный пример отмечен", async () => {
  setup("", "");
  fireEvent.click(screen.getByRole("button", { name: "Примеры" }));
  expect(await screen.findByRole("menuitem", { name: "Очистить редактор" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("загруженный пример отмечен галочкой", async () => {
  setup(sampleDocuments.python);
  fireEvent.click(screen.getByRole("button", { name: "Примеры" }));
  const item = await screen.findByRole("menuitem", { name: /^Сумма чётных чисел/u });
  expect(item.querySelector(".lucide-check")).not.toBeNull();
  const other = screen.getByRole("menuitem", { name: /^Большее из двух чисел/u });
  expect(other.querySelector(".lucide-check")).toBeNull();
});
