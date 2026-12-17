import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FlowchartView } from "@/features/flowchart/canvas/flowchart-view";
import { traceClass } from "@/features/flowchart/canvas/trace-links";
import type { BlockNavigation } from "@/features/flowchart/navigation/use-block-navigation";
import { fakeMatchMedia } from "../../../support/match-media";

const sheet = {
  width: 100,
  height: 100,
  svg: [
    '<svg viewBox="0 0 100 100"><g><path data-from="b1" data-to="b2" d="M0 0L0 10"/></g>',
    '<g data-block-id="b1"><g><rect width="5" height="5"/></g><g><text>x = 1</text></g></g>',
    '<g data-block-id="b2"><g><rect width="5" height="5"/></g><g><text>y = 2</text></g></g></svg>',
  ].join(""),
};
const blocks = [
  { id: "b1", sheet: 0, startLine: 1, endLine: 1 },
  { id: "b2", sheet: 0, startLine: 2, endLine: 2 },
];

let media: ReturnType<typeof fakeMatchMedia>;
beforeEach(() => {
  media = fakeMatchMedia();
  const animation = { finished: new Promise(() => {}), cancel: vi.fn() };
  Object.defineProperty(Element.prototype, "animate", {
    value: vi.fn(() => animation),
    configurable: true,
  });
});
afterEach(() => {
  media.restore();
  Object.defineProperty(Element.prototype, "animate", { value: undefined, configurable: true });
});

function view(navigation: Partial<BlockNavigation>) {
  const full = { blocks, onActivate: vi.fn(), ...navigation };
  render(<FlowchartView sheets={[sheet]} stale={false} navigation={full} />);
  return full;
}
const traces = () => document.querySelectorAll(`.${traceClass}`);

test("выделенный блок с анимацией: след выходящей линии", () => {
  view({ active: blocks[0], animate: true });
  expect(screen.getByRole("button", { name: /Строка 1/u })).toHaveAttribute("data-source-selected");
  expect(traces()).toHaveLength(1);
});

test("анимация выключена настройкой — следов нет", () => {
  view({ active: blocks[0], animate: false });
  expect(traces()).toHaveLength(0);
});

test("уменьшение движения в системе — блок выделен без анимации", () => {
  media.set("(prefers-reduced-motion: reduce)", true);
  view({ active: blocks[0], animate: true });
  expect(screen.getByRole("button", { name: /Строка 1/u })).toHaveAttribute("data-source-selected");
  expect(traces()).toHaveLength(0);
});

test("Enter и пробел на блоке открывают его строки", () => {
  const { onActivate } = view({});
  const block = screen.getByRole("button", { name: /Строка 2/u });
  fireEvent.keyDown(block, { key: "Enter" });
  fireEvent.keyDown(block, { key: " " });
  expect(onActivate).toHaveBeenCalledTimes(2);
  expect(onActivate).toHaveBeenCalledWith(blocks[1]);
});
