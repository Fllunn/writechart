import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { HomePage } from "@/pages/home-page/home-page";
import { codeField, editorView, select, setEditorText } from "../../support/code-editor";
import { lastWorker, replyReady, replyResult, stubWorker } from "../../support/fake-worker";
import { closeSettings, settingsDialog } from "../../support/home-page";
import { clearStorageAroundTests } from "../../support/memory-storage";

const sheet = () => ({ svg: '<svg viewBox="0 0 100 100"/>', width: 100, height: 100 });
const reply = () => replyResult([sheet()]);

clearStorageAroundTests();

beforeEach(() => {
  stubWorker();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("настройки отправляют в воркер только оформление выбранного набора", () => {
  render(<HomePage />);
  replyReady();
  reply();
  const dialog = settingsDialog();
  fireEvent.click(within(dialog).getByRole("radio", { name: "Свой" }));
  reply();
  fireEvent.click(within(dialog).getByRole("radio", { name: "На всех линиях" }));
  fireEvent.click(within(dialog).getByRole("radio", { name: "+ / −" }));
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Текст конечного блока" }), {
    target: { value: "Стоп" },
  });
  reply();
  expect(lastWorker().requests.at(-1)).toMatchObject({
    appearance: { arrows: "all", branchLabels: "signs", endLabel: "Стоп" },
  });
  fireEvent.click(within(dialog).getByRole("radio", { name: "По ГОСТ" }));
  reply();
  expect(lastWorker().requests.at(-1)).not.toHaveProperty("appearance");
});

function selectedText() {
  const { state } = editorView();
  return state.sliceDoc(state.selection.main.from, state.selection.main.to);
}

function replyBlocks() {
  act(() =>
    lastWorker().onmessage?.({
      data: {
        type: "result",
        sheets: [
          {
            ...sheet(),
            svg: '<svg viewBox="0 0 100 100"><g data-block-id="a"><text>x</text></g><g data-block-id="b"><text>y</text></g><g data-block-id="end"><text>Конец</text></g></svg>',
          },
        ],
        sourceBlocks: [
          { id: "a", sheet: 0, startLine: 1, endLine: 1 },
          { id: "b", sheet: 0, startLine: 2, endLine: 3 },
        ],
        warnings: [],
        errors: [],
      },
    }),
  );
}

test("блок выделяет исходник, а перенос курсора меняет подсветку", async () => {
  render(<HomePage />);
  await closeSettings();
  replyReady();
  reply();
  setEditorText("x = 1\ny = 2\nz = 3");
  replyBlocks();
  const a = screen.getByRole("button", { name: "Строка 1: x" });
  const b = screen.getByRole("button", { name: "Строки 2–3: y" });
  fireEvent.keyDown(b, { key: "Enter" });
  expect(codeField()).toHaveFocus();
  expect(selectedText()).toBe("y = 2\nz = 3");
  expect(b).toHaveAttribute("data-source-selected");
  select(0);
  expect(a).toHaveAttribute("data-source-selected");
  expect(b).not.toHaveAttribute("data-source-selected");
  setEditorText("x = 9");
  expect(a).not.toHaveAttribute("role");
});
