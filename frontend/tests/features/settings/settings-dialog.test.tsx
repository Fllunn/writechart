import { fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { SettingsDialog } from "@/features/settings/settings-dialog";
import { defaultSettings, type Settings } from "@/features/settings/settings-model";
import { useSettings } from "@/features/settings/use-settings";
import { clearStorageAroundTests } from "../../support/memory-storage";

clearStorageAroundTests();

function Harness() {
  const { settings, update, reset } = useSettings();
  return (
    <>
      <output data-testid="settings">{JSON.stringify(settings)}</output>
      <SettingsDialog settings={settings} onChange={update} onReset={reset} />
    </>
  );
}

const current = (): Settings => JSON.parse(screen.getByTestId("settings").textContent ?? "{}");

function open() {
  fireEvent.click(screen.getByRole("button", { name: "Настройки" }));
  return screen.getByRole("dialog", { name: "Настройки" });
}

test("разделы и кнопки диалога", () => {
  render(<Harness />);
  const dialog = open();
  const sections = ["Блок-схема", "Оформление схемы", "Редактор кода"];
  expect(
    within(dialog)
      .getAllByRole("region")
      .map((region) => within(region).getByRole("heading").textContent),
  ).toEqual(sections);
  expect(
    within(within(dialog).getByRole("region", { name: "Блок-схема" })).getByRole("switch", {
      name: "Анимация при выборе блока",
    }),
  ).toHaveAccessibleDescription("При нажатии на блок линии от него выделяются цветом");
  for (const name of sections) {
    expect(within(dialog).getByRole("heading", { name })).toBeInTheDocument();
  }
  expect(within(dialog).getByRole("button", { name: "По умолчанию" })).toBeDisabled();
  expect(within(dialog).queryByRole("button", { name: "Готово" })).toBeNull();
});

test.each([
  ["Показывать комментарии из кода", "comments", false],
  ["Разбивать схему на листы", "splitSheets", false],
  ["Сетка", "grid", true],
  ["Переносить длинные строки", "wrapLines", false],
  ["Анимация при выборе блока", "linkAnimation", false],
] as const)("переключатель «%s» меняет настройку", (name, field, value) => {
  render(<Harness />);
  fireEvent.click(within(open()).getByRole("switch", { name: new RegExp(name) }));
  expect(current()[field]).toBe(value);
});

test("размер шрифта: шаг 1, пределы 13–22", () => {
  render(<Harness />);
  const dialog = open();
  const more = within(dialog).getByRole("button", { name: "Увеличить шрифт" });
  for (let step = 0; step < 3; step++) fireEvent.click(more);
  expect(current().editorFontSize).toBe(19);
  for (let step = 0; step < 10; step++) fireEvent.click(more);
  expect(current().editorFontSize).toBe(22);
  expect(more).toBeDisabled();
  const less = within(dialog).getByRole("button", { name: "Уменьшить шрифт" });
  for (let step = 0; step < 12; step++) fireEvent.click(less);
  expect(current().editorFontSize).toBe(13);
  expect(less).toBeDisabled();
});

test("оформление: свой набор и его поля", () => {
  render(<Harness />);
  const dialog = open();
  fireEvent.click(within(dialog).getByRole("radio", { name: "Свой" }));
  fireEvent.click(within(dialog).getByRole("radio", { name: "На всех линиях" }));
  fireEvent.click(within(dialog).getByRole("radio", { name: "+ / −" }));
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Текст конечного блока" }), {
    target: { value: "Стоп" },
  });
  expect(current().appearance).toEqual({
    preset: "custom",
    custom: { arrows: "all", branchLabels: "signs", startLabel: "", endLabel: "Стоп" },
  });
  fireEvent.click(within(dialog).getByRole("radio", { name: "По ГОСТ" }));
  expect(current().appearance.preset).toBe("gost");
  expect(within(dialog).queryByRole("textbox")).toBeNull();
  fireEvent.click(within(dialog).getByRole("radio", { name: "Свой" }));
  expect(within(dialog).getByRole("radio", { name: "На всех линиях" })).toBeChecked();
  expect(within(dialog).getByRole("radio", { name: "+ / −" })).toBeChecked();
  expect(within(dialog).getByRole("textbox", { name: "Текст конечного блока" })).toHaveValue(
    "Стоп",
  );
});

test("«По умолчанию» возвращает умолчания", () => {
  render(<Harness />);
  const dialog = open();
  fireEvent.click(within(dialog).getByRole("switch", { name: /Сетка/ }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Увеличить шрифт" }));
  fireEvent.click(within(dialog).getByRole("radio", { name: "Свой" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "По умолчанию" }));
  expect(current()).toEqual(defaultSettings);
});

test("Сброс учитывает скрытое оформление и сохраняет ширину панелей", () => {
  const defaults = { ...defaultSettings, splitRatio: 55 };
  localStorage.setItem("writechart:settings", JSON.stringify({ version: 1, settings: defaults }));
  const { unmount } = render(<Harness />);
  const view = within(open());
  const reset = view.getByRole("button", { name: "По умолчанию" });
  expect(reset).toBeDisabled();
  fireEvent.click(view.getByRole("radio", { name: "Свой" }));
  fireEvent.click(view.getByRole("radio", { name: "На всех линиях" }));
  fireEvent.click(view.getByRole("radio", { name: "По ГОСТ" }));
  expect(reset).toBeEnabled();
  fireEvent.click(view.getByRole("switch", { name: "Сетка" }));
  fireEvent.click(view.getByRole("button", { name: "Увеличить шрифт" }));
  fireEvent.click(reset);
  expect(reset).toBeDisabled();
  expect(screen.queryByText("Отменить")).toBeNull();
  expect(current()).toEqual(defaults);
  unmount();
  expect(renderHook(useSettings).result.current.settings).toEqual(defaults);
});

test("комментарии доступны и включаются при экспорте", () => {
  localStorage.setItem(
    "writechart:settings",
    JSON.stringify({ version: 1, settings: { ...defaultSettings, comments: true } }),
  );
  render(<Harness />);
  const toggle = within(open()).getByRole("switch", { name: /Показывать комментарии из кода/ });
  expect(toggle).not.toHaveAttribute("aria-disabled", "true");
  expect(toggle).toBeChecked();
  expect(toggle).toHaveAccessibleDescription("Комментарии попадут в экспорт");
});

test("Крестик закрывает диалог", async () => {
  render(<Harness />);
  fireEvent.click(within(open()).getByRole("button", { name: "Close" }));
  await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("useSettings и диалог: изменение сохраняется после перезагрузки", () => {
  const { unmount } = render(<Harness />);
  fireEvent.click(within(open()).getByRole("button", { name: "Увеличить шрифт" }));
  unmount();
  expect(renderHook(useSettings).result.current.settings.editorFontSize).toBe(17);
});
