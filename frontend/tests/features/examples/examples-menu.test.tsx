import { fireEvent, render, screen, within } from "@testing-library/react";
import { sampleDocuments, starterTemplates } from "@writechart/core/sample-code";
import { expect, test, vi } from "vitest";
import { examplesOf, openingExample } from "@/features/examples/catalog";
import { ExamplesMenu } from "@/features/examples/examples-menu";

test("состав по языку: Python — пример и шаблоны, остальные — их пример", () => {
  expect(examplesOf("python").map(({ label }) => label)).toEqual([
    "Пример",
    "Ветвление",
    "Цикл",
    "Поиск максимума",
    "Сортировка",
  ]);
  for (const language of ["pascal", "cpp", "csharp"] as const) {
    expect(examplesOf(language)).toEqual([openingExample(language)]);
    expect(examplesOf(language)[0]?.code).toBe(sampleDocuments[language]);
  }
  expect(openingExample("python").title).toBe("");
  expect(examplesOf("python")[2]).toMatchObject({ title: "Цикл", code: starterTemplates[1].code });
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
  await choose("Цикл");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(onLoad).toHaveBeenCalledWith(expect.objectContaining({ label: "Цикл" }));
});

test("изменённый код: вопрос «Заменить текущий код?», «Заменить» загружает", async () => {
  const { onLoad } = setup("x = 1");
  await choose("Ветвление");
  const dialog = screen.getByRole("alertdialog", { name: "Заменить текущий код?" });
  expect(onLoad).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Заменить" }));
  expect(onLoad).toHaveBeenCalledWith(expect.objectContaining({ label: "Ветвление" }));
});

test("отказ от замены ничего не меняет", async () => {
  const { onLoad } = setup("x = 1");
  await choose("Цикл");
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
  const item = await screen.findByRole("menuitem", { name: /^Пример/u });
  expect(item.querySelector(".lucide-check")).not.toBeNull();
  const other = screen.getByRole("menuitem", { name: /^Цикл/u });
  expect(other.querySelector(".lucide-check")).toBeNull();
});
