import { fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { SettingsDialog } from "@/features/settings/settings-dialog";
import { defaultSettings, type Settings } from "@/features/settings/settings-model";
import { useSettings } from "@/features/settings/use-settings";
import { clearStorageAroundTests } from "../../support/memory-storage";

clearStorageAroundTests();

function Harness({ csharp = false }: { readonly csharp?: boolean }) {
  const { settings, update, reset } = useSettings();
  return (
    <>
      <output data-testid="settings">{JSON.stringify(settings)}</output>
      <SettingsDialog
        settings={settings}
        onChange={update}
        onReset={reset}
        commentsUnavailable={csharp}
      />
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
  for (const name of ["Блок-схема", "Оформление схемы", "Редактор"]) {
    expect(within(dialog).getByRole("heading", { name })).toBeInTheDocument();
  }
  expect(within(dialog).getByRole("button", { name: "Сбросить" })).toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Готово" })).toBeInTheDocument();
});

test.each([
  ["Показывать комментарии", "comments", true],
  ["Разбивать на листы", "splitSheets", false],
  ["Сетка", "grid", true],
  ["Переносить длинные строки", "wrapLines", false],
  ["Анимация связей", "linkAnimation", false],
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
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Конечный блок" }), {
    target: { value: "Стоп" },
  });
  expect(current().appearance).toEqual({
    preset: "custom",
    custom: { arrows: "all", branchLabels: "signs", startLabel: "", endLabel: "Стоп" },
  });
  fireEvent.click(within(dialog).getByRole("radio", { name: "Строго по ГОСТ" }));
  expect(current().appearance.preset).toBe("gost");
});

test("«Сбросить» возвращает умолчания", () => {
  render(<Harness />);
  const dialog = open();
  fireEvent.click(within(dialog).getByRole("switch", { name: /Сетка/ }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Увеличить шрифт" }));
  fireEvent.click(within(dialog).getByRole("radio", { name: "Свой" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Сбросить" }));
  expect(current()).toEqual(defaultSettings);
});

test("в C# комментарии недоступны с пояснением", () => {
  localStorage.setItem(
    "writechart:settings",
    JSON.stringify({ version: 1, settings: { ...defaultSettings, comments: true } }),
  );
  render(<Harness csharp />);
  const toggle = within(open()).getByRole("switch", { name: /Показывать комментарии/ });
  expect(toggle).toHaveAttribute("aria-disabled", "true");
  expect(toggle).not.toBeChecked();
  expect(toggle).toHaveAccessibleDescription("Недоступно для C#");
});

test("«Готово» закрывает диалог", async () => {
  render(<Harness />);
  fireEvent.click(within(open()).getByRole("button", { name: "Готово" }));
  await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("useSettings и диалог: изменение сохраняется после перезагрузки", () => {
  const { unmount } = render(<Harness />);
  fireEvent.click(within(open()).getByRole("button", { name: "Увеличить шрифт" }));
  unmount();
  expect(renderHook(useSettings).result.current.settings.editorFontSize).toBe(17);
});
