import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { headerHeight, measure, paperSelector, scrollToSheet, size } from "./sheet-boxes";
import { listenToCanvas } from "./zoom-input";
import {
  anchorDelta,
  bounded,
  constrain,
  drawingPercent,
  fitPercent,
  visiblePage,
  type Box,
  type Point,
  type Fit,
} from "./zoom-geometry";

function fitDrawing(
  node: HTMLElement,
  mode: Fit,
  index: number,
  current: number,
  apply: (node: HTMLElement, value: number) => void,
) {
  const papers = node.querySelectorAll(paperSelector);
  if (mode !== "page" && !(mode === "initial" && papers.length === 1)) return false;
  const svg = papers[index]?.querySelector("svg");
  const matrix = svg?.getScreenCTM?.();
  if (!svg || !matrix) return false;
  // SVG ядра масштабируется без поворота. getBBox исключает поля самого SVG.
  const bounds = svg.getBBox();
  const drawing = { width: bounds.width * matrix.a, height: bounds.height * matrix.d };
  const view = { width: node.clientWidth - 32, height: node.clientHeight - 32 };
  const value = drawingPercent(mode, view, drawing, current);
  if (value === null) return false;
  apply(node, value);
  const scaled = svg.getScreenCTM();
  if (!scaled) return false;
  const origin = node.getBoundingClientRect();
  node.scrollLeft +=
    scaled.e + (bounds.x + bounds.width / 2) * scaled.a - origin.left - node.clientWidth / 2;
  node.scrollTop +=
    scaled.f + (bounds.y + bounds.height / 2) * scaled.d - origin.top - node.clientHeight / 2;
  return true;
}

export function keepVisible(node: HTMLElement) {
  const delta = constrain(measure(node), size(node));
  if (delta.x) node.scrollLeft += delta.x;
  if (delta.y) node.scrollTop += delta.y;
}

function position(node: HTMLElement, mode: Fit, index: number) {
  const boxes = measure(node);
  const current = boxes[index];
  if (!current) return;
  const first = mode === "all" ? boxes[0] : current;
  const last = mode === "all" ? boxes[boxes.length - 1] : current;
  const header = headerHeight(node);
  const height = last.y + last.height - first.y + header;
  node.scrollLeft += current.x + (current.width - node.clientWidth) / 2;
  node.scrollTop += first.y - header - Math.max(8, (node.clientHeight - height) / 2);
}

function anchoredPage(node: HTMLElement, boxes: Box[], anchor: Point) {
  const underPointer = boxes.findIndex(
    ({ x, y, width, height }) =>
      anchor.x >= x && anchor.x <= x + width && anchor.y >= y && anchor.y <= y + height,
  );
  return underPointer < 0 ? visiblePage(boxes, size(node)) : underPointer;
}

function fitPages(
  node: HTMLElement,
  boxes: Box[],
  mode: Fit,
  index: number,
  current: number,
  apply: (node: HTMLElement, value: number) => void,
) {
  if (fitDrawing(node, mode, index, current, apply)) return;
  const factor = 100 / current;
  const pages = boxes.map((box) => ({ width: box.width * factor, height: box.height * factor }));
  const available = { width: node.clientWidth - 16, height: node.clientHeight - 16 };
  const header = headerHeight(node);
  apply(node, fitPercent(mode, available, pages, index, header, 24));
  // После уменьшения листа кнопки могут перенестись на следующую строку.
  const wrapped = headerHeight(node);
  if (wrapped > header) {
    apply(node, fitPercent(mode, available, pages, index, wrapped, 24));
  }
  position(node, mode, index);
}

function observeViewport(node: HTMLElement, refit: () => void) {
  let previous = "";
  function resize() {
    const key = node.clientWidth + "x" + node.clientHeight;
    if (key === previous) return;
    previous = key;
    refit();
  }
  resize();
  if (typeof ResizeObserver === "undefined") return;
  const observer = new ResizeObserver(resize);
  observer.observe(node);
  return () => observer.disconnect();
}
export function useZoom(count: number, content: ReactNode, onUserZoom?: () => void) {
  const listener = useRef(onUserZoom);
  useLayoutEffect(() => {
    listener.current = onUserZoom;
  });
  const viewport = useRef<HTMLElement>(null);
  const state = useRef<{ mode: Fit | "manual"; index: number; percent: number }>({
    mode: "initial",
    index: 0,
    percent: 100,
  });
  const [percent, setPercent] = useState(100);

  function apply(node: HTMLElement, value: number) {
    state.current.percent = value;
    node.style.setProperty("--zoom", String(value / 100));
    setPercent(value);
  }
  function zoom(value: number, point?: Point) {
    const node = viewport.current;
    if (!node) return;
    const anchor = point ?? { x: node.clientWidth / 2, y: node.clientHeight / 2 };
    const boxes = measure(node);
    // Курсор может быть на соседнем листе. Между листами есть немасштабируемый зазор.
    const index = anchoredPage(node, boxes, anchor);
    const before = boxes[index];
    state.current.mode = "manual";
    const next = bounded(value);
    if (!point && next !== state.current.percent) listener.current?.();
    apply(node, next);
    if (before?.width && before.height) {
      const delta = anchorDelta(before, measure(node)[index], anchor);
      node.scrollLeft += delta.x;
      node.scrollTop += delta.y;
      keepVisible(node);
    }
  }

  function fit(mode: Fit, reuse = false) {
    const node = viewport.current;
    if (!node) return;
    const boxes = measure(node);
    const target = mode === "initial" || mode === "all" ? 0 : visiblePage(boxes, size(node));
    const index = reuse ? Math.min(state.current.index, boxes.length - 1) : target;
    Object.assign(state.current, { mode, index });
    if (!boxes[index]?.width || !node.clientWidth) return;
    if (!reuse) listener.current?.();
    fitPages(node, boxes, mode, index, state.current.percent, apply);
  }

  const active = count > 0;
  useLayoutEffect(() => {
    const node = viewport.current;
    if (node)
      return listenToCanvas(
        node,
        () => state.current.percent,
        zoom,
        () => listener.current,
      );
  }, [active]);
  useLayoutEffect(() => {
    const node = viewport.current;
    if (!active || !node) return;
    return observeViewport(node, () => {
      const mode = state.current.mode;
      if (mode === "manual") keepVisible(node);
      else fit(mode, true);
    });
  }, [active]);
  useLayoutEffect(() => {
    if (viewport.current) keepVisible(viewport.current);
  }, [content]);
  const goToSheet = (index: number) => viewport.current && scrollToSheet(viewport.current, index);
  return { viewport, percent, zoom, fit, goToSheet };
}
