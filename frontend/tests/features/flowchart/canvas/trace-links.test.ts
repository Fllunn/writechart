import { afterEach, expect, test, vi } from "vitest";
import { motionReduced, traceClass, traceLinks } from "@/features/flowchart/canvas/trace-links";
import { fakeMatchMedia } from "../../../support/match-media";

const svgNs = "http://www.w3.org/2000/svg";

function drawing() {
  const svg = document.createElementNS(svgNs, "svg");
  svg.innerHTML = [
    '<g><path data-from="d" data-to="x" d="M0 0L0 10"/><path data-from="d" data-to="y" d="M0 0L10 0"/><path data-from="x" d="M1 1"/></g>',
    '<g data-block-id="d"><g><polygon points="0,0 1,1"/></g><g><text>a &lt; b</text></g></g>',
  ].join("");
  document.body.append(svg);
  return svg;
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function stubAnimate() {
  const finishers: (() => void)[] = [];
  const cancel = vi.fn();
  const animate = vi.fn(function (this: Element) {
    let finish = () => {};
    const finished = new Promise<void>((resolve) => (finish = resolve));
    finishers.push(finish);
    return { finished, cancel } as unknown as Animation;
  });
  Object.defineProperty(Element.prototype, "animate", { value: animate, configurable: true });
  return { animate, cancel, finishers };
}

test("прорисовывает только линии, выходящие из блока, и вспыхивает фигурой", () => {
  const { animate } = stubAnimate();
  const svg = drawing();
  traceLinks(svg.querySelector<SVGGElement>("[data-block-id]")!);
  const traces = svg.querySelectorAll(`.${traceClass}`);
  expect(traces).toHaveLength(2);
  for (const trace of traces) {
    expect(trace).not.toHaveAttribute("data-from");
    expect(trace).toHaveAttribute("aria-hidden", "true");
  }
  // Фигура + две линии.
  expect(animate).toHaveBeenCalledTimes(3);
});

test("следы удаляются после окончания анимации", async () => {
  const { finishers } = stubAnimate();
  const svg = drawing();
  traceLinks(svg.querySelector<SVGGElement>("[data-block-id]")!);
  for (const finish of finishers) finish();
  await Promise.resolve();
  await Promise.resolve();
  expect(svg.querySelectorAll(`.${traceClass}`)).toHaveLength(0);
});

test("отмена останавливает анимацию и удаляет следы", () => {
  const { cancel } = stubAnimate();
  const svg = drawing();
  const stop = traceLinks(svg.querySelector<SVGGElement>("[data-block-id]")!);
  stop();
  expect(cancel).toHaveBeenCalledTimes(3);
  expect(svg.querySelectorAll(`.${traceClass}`)).toHaveLength(0);
});

test("без WAAPI следы не остаются", () => {
  Object.defineProperty(Element.prototype, "animate", { value: undefined, configurable: true });
  const svg = drawing();
  traceLinks(svg.querySelector<SVGGElement>("[data-block-id]")!)();
  expect(svg.querySelectorAll(`.${traceClass}`)).toHaveLength(0);
});

test("уменьшение движения в системе определяется медиазапросом", () => {
  const media = fakeMatchMedia({ "(prefers-reduced-motion: reduce)": true });
  expect(motionReduced()).toBe(true);
  media.set("(prefers-reduced-motion: reduce)", false);
  expect(motionReduced()).toBe(false);
  media.restore();
});
