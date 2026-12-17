import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { SplitDivider } from "@/features/workspace/split-divider";
import { clampRatio, ratioLimits } from "@/features/workspace/split-ratio";

function Harness({ initial = 39 }: { readonly initial?: number }) {
  const [ratio, setRatio] = useState(initial);
  return <SplitDivider ratio={ratio} onChange={setRatio} controls="a b" />;
}

const separator = () => screen.getByRole("separator", { name: "Ширина области кода" });

test("стрелки меняют ширину на 2 %, Enter возвращает 39 %", () => {
  render(<Harness />);
  fireEvent.keyDown(separator(), { key: "ArrowRight" });
  fireEvent.keyDown(separator(), { key: "ArrowRight" });
  expect(separator()).toHaveAttribute("aria-valuenow", "43");
  fireEvent.keyDown(separator(), { key: "ArrowLeft" });
  expect(separator()).toHaveAttribute("aria-valuenow", "41");
  fireEvent.keyDown(separator(), { key: "Enter" });
  expect(separator()).toHaveAttribute("aria-valuenow", "39");
});

test("сообщает минимум и максимум; области не уже 340 px", () => {
  window.innerWidth = 1000;
  render(<Harness initial={60} />);
  expect(separator()).toHaveAttribute("aria-valuemin", "34");
  expect(separator()).toHaveAttribute("aria-valuemax", "66");
  expect(separator()).toHaveAttribute("aria-orientation", "vertical");
  expect(separator()).toHaveAttribute("aria-controls", "a b");
  for (let step = 0; step < 10; step++) fireEvent.keyDown(separator(), { key: "ArrowRight" });
  expect(separator()).toHaveAttribute("aria-valuenow", "66");
});

test("другие клавиши не перехватываются", () => {
  render(<Harness />);
  expect(fireEvent.keyDown(separator(), { key: "a" })).toBe(true);
  expect(fireEvent.keyDown(separator(), { key: "Enter" })).toBe(false);
});

test("пределы считаются от ширины", () => {
  expect(ratioLimits(1700)).toEqual({ min: 20, max: 80 });
  expect(ratioLimits(500).min).toBe(50);
  expect(clampRatio(5, 1700)).toBe(20);
  expect(clampRatio(95, 1700)).toBe(80);
});

test("перетаскивание мышью задаёт долю по положению указателя", () => {
  render(
    <div>
      <Harness />
    </div>,
  );
  const node = separator();
  const parent = node.parentElement as HTMLElement;
  parent.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
  node.setPointerCapture = () => {};
  node.hasPointerCapture = () => true;
  fireEvent.pointerDown(node, { pointerId: 1 });
  expect(node).toHaveAttribute("data-moving", "true");
  fireEvent.pointerMove(node, { pointerId: 1, clientX: 500 });
  expect(node).toHaveAttribute("aria-valuenow", "50");
  fireEvent.lostPointerCapture(node, { pointerId: 1 });
  expect(node).toHaveAttribute("data-moving", "false");
});
