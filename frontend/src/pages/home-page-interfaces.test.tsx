import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { FlowchartMessage, FlowchartRequest } from "@/features/flowchart/flowchart-protocol";
import { HomePage } from "./home-page";

class FakeWorker {
  static current: FakeWorker;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  requests: FlowchartRequest[] = [];

  constructor() {
    FakeWorker.current = this;
  }

  postMessage(request: FlowchartMessage) {
    if (request.type === "build") this.requests.push(request);
  }

  terminate() {}
}

const worker = () => FakeWorker.current;
const ready = () => act(() => worker().onmessage?.({ data: { type: "ready" } }));
const sheet = () => ({ svg: '<svg viewBox="0 0 100 100"/>', width: 100, height: 100 });
const reply = () =>
  act(() =>
    worker().onmessage?.({
      data: { type: "result", sheets: [sheet()], warnings: [], errors: [] },
    }),
  );

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("Worker", FakeWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

test("панель отправляет в воркер только оформление выбранного набора", () => {
  render(<HomePage />);
  ready();
  reply();
  const summary = screen.getByText("Оформление схемы");
  fireEvent.click(summary);
  const preset = screen.getByLabelText("Набор оформления");
  fireEvent.change(preset, { target: { value: "custom" } });
  reply();
  fireEvent.change(screen.getByLabelText("Стрелки"), { target: { value: "all" } });
  fireEvent.change(screen.getByLabelText("Подписи ветвей"), { target: { value: "signs" } });
  fireEvent.change(screen.getByLabelText("Конечный блок"), { target: { value: "Стоп" } });
  reply();
  expect(worker().requests.at(-1)).toMatchObject({
    appearance: { arrows: "all", branchLabels: "signs", endLabel: "Стоп" },
  });
  fireEvent.change(preset, { target: { value: "gost" } });
  reply();
  expect(worker().requests.at(-1)).not.toHaveProperty("appearance");
});

test("блок выделяет исходник, а перенос курсора меняет подсветку", () => {
  render(<HomePage />);
  const code = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Код программы" });
  code.style.lineHeight = "24px";
  ready();
  reply();
  fireEvent.change(code, { target: { value: "x = 1\ny = 2\nz = 3" } });
  act(() =>
    worker().onmessage?.({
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
  const a = screen.getByRole("button", { name: "Строка 1: x" });
  const b = screen.getByRole("button", { name: "Строки 2–3: y" });
  fireEvent.keyDown(b, { key: "Enter" });
  expect(code).toHaveFocus();
  expect(code.value.slice(code.selectionStart, code.selectionEnd)).toBe("y = 2\nz = 3");
  expect(b).toHaveAttribute("data-source-selected");
  code.setSelectionRange(0, 0);
  fireEvent.select(code);
  expect(a).toHaveAttribute("data-source-selected");
  expect(b).not.toHaveAttribute("data-source-selected");
  fireEvent.change(code, { target: { value: "x = 9" } });
  expect(a).not.toHaveAttribute("role");
});
