import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { useCurrentSheet } from "@/features/flowchart/canvas/use-current-sheet";

afterEach(() => vi.restoreAllMocks());

/** Три листа по 500 px высотой с зазором 60 px; область 400 px. */
function Harness({ count = 3 }: { readonly count?: number }) {
  const viewport = useRef<HTMLDivElement>(null);
  const current = useCurrentSheet(viewport, count);
  return (
    <div ref={viewport} data-testid="viewport">
      <output>{current}</output>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} data-page-content="">
          <div data-sheet={index} />
        </div>
      ))}
    </div>
  );
}

function layout() {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const index = this.dataset.sheet;
    if (index === undefined) return new DOMRect(0, 0, 400, 400);
    const view = this.closest<HTMLElement>('[data-testid="viewport"]');
    return new DOMRect(0, Number(index) * 560 - (view?.scrollTop ?? 0), 400, 500);
  });
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((run) => {
    run(0);
    // Синхронный кадр уже выполнен: нового ожидания нет.
    return 0;
  });
}

test("текущий — лист с наибольшей видимой площадью, при прокрутке меняется", () => {
  layout();
  render(<Harness />);
  expect(screen.getByRole("status")).toHaveTextContent("0");
  const view = screen.getByTestId("viewport");
  act(() => {
    view.scrollTop = 700;
    view.dispatchEvent(new Event("scroll"));
  });
  expect(screen.getByRole("status")).toHaveTextContent("1");
  act(() => {
    view.scrollTop = 1200;
    view.dispatchEvent(new Event("scroll"));
  });
  expect(screen.getByRole("status")).toHaveTextContent("2");
});

test("при равной видимой площади — верхний лист", () => {
  layout();
  render(<Harness />);
  const view = screen.getByTestId("viewport");
  // Видны 220 px первого и 220 px второго листа: 280…500 и 560…780 при окне 280…680.
  act(() => {
    view.scrollTop = 280;
    view.dispatchEvent(new Event("scroll"));
  });
  expect(screen.getByRole("status")).toHaveTextContent("0");
});

test("число листов уменьшилось — номер в пределах", () => {
  layout();
  const { rerender } = render(<Harness />);
  const view = screen.getByTestId("viewport");
  act(() => {
    view.scrollTop = 1200;
    view.dispatchEvent(new Event("scroll"));
  });
  rerender(<Harness count={1} />);
  expect(screen.getByRole("status")).toHaveTextContent("0");
});
