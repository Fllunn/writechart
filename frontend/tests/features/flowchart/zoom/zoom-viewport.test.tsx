import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { FlowchartView } from "@/features/flowchart/canvas/flowchart-view";

const sheet = {
  width: 165,
  height: 257,
  svg: '<svg viewBox="0 0 165 257"><text>тест</text></svg>',
};
const preview = (count = 1) => (
  <FlowchartView sheets={Array.from({ length: count }, () => sheet)} stale={false} />
);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const view = () => screen.getByRole("region", { name: "Область просмотра схемы" });
const menu = () => fireEvent.click(button(/Масштаб/));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function layout() {
  let resize = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(fn: () => void) {
        resize = fn;
      }
      observe() {}
      disconnect() {}
    },
  );
  let width = 416;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(552);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const region = this.closest<HTMLElement>('[aria-label="Область просмотра схемы"]');
    if (!region || !this.matches('[data-testid="grid-paper"]')) return new DOMRect();
    const k = Number(region.style.getPropertyValue("--zoom") || 1);
    const second = this.closest("section")?.getAttribute("aria-label") === "Лист 2";
    return new DOMRect(
      8 - region.scrollLeft,
      44 - region.scrollTop + (second ? 500 * k + 60 : 0),
      400 * k,
      (second ? 1000 : 500) * k,
    );
  });
  return (next: number) => {
    width = next;
    act(resize);
  };
}
test("автоматический режим реагирует на размер, ручной сохраняется до перезагрузки", () => {
  const resize = layout();
  const app = render(preview());
  expect(button(/Масштаб/)).toHaveTextContent("100%");
  resize(316);
  expect(button(/Масштаб/)).toHaveTextContent("75%");
  fireEvent.click(button("Увеличить"));
  view().scrollTop = 72;
  app.rerender(preview());
  expect(view().scrollTop).toBe(72);
  resize(216);
  expect(button(/Масштаб/)).toHaveTextContent("85%");
  app.unmount();
  render(preview());
  expect(button(/Масштаб/)).toHaveTextContent("50%");
});
test("Ctrl с колесом удерживает точку на частично видимом соседнем листе", () => {
  layout();
  render(preview(2));
  view().scrollTop = 100;
  fireEvent.wheel(view(), { ctrlKey: true, deltaY: -100, clientX: 108, clientY: 524 });
  expect(button(/Масштаб/)).toHaveTextContent("110%");
  expect(view().scrollTop).toBeCloseTo(152);
  expect(view().scrollLeft).toBeCloseTo(10);
});

test("масштаб под областью прокрутки, клавиши области меняют его", () => {
  render(preview());
  const controls = screen.getByRole("group", { name: "Масштаб схемы" });
  expect(view()).not.toContainElement(controls);
  fireEvent.click(button("Уменьшить"));
  fireEvent.click(button("Уменьшить"));
  fireEvent.click(button("Уменьшить"));
  expect(button(/Масштаб/)).toHaveTextContent("70%");
  fireEvent.keyDown(view(), { key: "+" });
  expect(button(/Масштаб/)).toHaveTextContent("80%");
  fireEvent.keyDown(view(), { key: "-" });
  expect(button(/Масштаб/)).toHaveTextContent("70%");
  expect(fireEvent.keyDown(view(), { key: "+", ctrlKey: true })).toBe(true);
  expect(button(/Масштаб/)).toHaveTextContent("70%");
});

test("вписывание ориентируется на содержимое SVG, а по ширине — на бумагу", () => {
  layout();
  const app = render(preview());
  const svg = screen.getByTestId("grid-paper").querySelector("svg")!;
  Object.assign(svg, {
    getBBox: () => ({ x: 10, y: 20, width: 120, height: 100 }),
    getScreenCTM: () => {
      const region = svg.closest<HTMLElement>('[aria-label="Область просмотра схемы"]')!;
      const scale = Number(region.style.getPropertyValue("--zoom") || 1);
      return {
        a: scale,
        d: scale,
        e: 100 * scale - region.scrollLeft,
        f: 100 * scale - region.scrollTop,
      };
    },
  });
  fireEvent.click(button("Вписать"));
  expect(button(/Масштаб/)).toHaveTextContent("320%");
  expect(view().scrollLeft).toBeCloseTo(336);
  expect(view().scrollTop).toBeCloseTo(268);
  menu();
  fireEvent.click(screen.getByText("По ширине"));
  expect(button(/Масштаб/)).toHaveTextContent("100%");
  app.rerender(preview(2));
  menu();
  fireEvent.click(screen.getByText("Вписать все листы"));
  expect(button(/Масштаб/)).toHaveTextContent("29%");
});

test("меню управляется клавиатурой, кнопки используют шаг 10", () => {
  render(preview());
  menu();
  const items = screen.getAllByRole("menuitem");
  expect(items.map((item) => item.textContent)).toEqual([
    "По ширине",
    "50%",
    "75%",
    "100%",
    "125%",
    "150%",
    "200%",
    "300%",
    "400%",
  ]);
  expect(items[0]).toHaveFocus();
  fireEvent.keyDown(items[0], { key: "ArrowDown" });
  expect(items[1]).toHaveFocus();
  fireEvent.keyDown(items[1], { key: "Escape" });
  expect(button(/Масштаб/)).toHaveFocus();
  expect(screen.queryByRole("menu")).toBeNull();
  menu();
  fireEvent.click(screen.getByText("75%"));
  fireEvent.click(button("Уменьшить"));
  expect(button(/Масштаб/)).toHaveTextContent("65%");
  expect(screen.queryByRole("textbox")).toBeNull();
});
test("вписывание выбирает наиболее видимый лист, обзор учитывает оба", () => {
  layout();
  render(preview(2));
  view().scrollTop = 480;
  fireEvent.click(button("Вписать"));
  expect(button(/Масштаб/)).toHaveTextContent("50%");
  menu();
  fireEvent.click(screen.getByText("Вписать все листы"));
  expect(button(/Масштаб/)).toHaveTextContent("29%");
  expect(button("Уменьшить")).toBeDisabled();
  menu();
  fireEvent.click(screen.getByText("По ширине"));
  expect(button(/Масштаб/)).toHaveTextContent("100%");
});
