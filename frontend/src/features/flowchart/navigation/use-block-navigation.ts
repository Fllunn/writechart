import { useLayoutEffect, useRef, type RefObject } from "react";
import { blockKeys } from "../canvas/canvas-shortcuts";
import { motionReduced, traceLinks } from "../canvas/trace-links";
import type { FlowchartSourceBlock } from "../engine/flowchart-source";

export interface BlockNavigation {
  readonly blocks: readonly FlowchartSourceBlock[];
  readonly active?: FlowchartSourceBlock;
  readonly onActivate: (block: FlowchartSourceBlock) => void;
  /** Счётчик повторного нажатия на выделенный блок: каждый шаг повторяет анимацию. */
  readonly replay?: number;
  /** Анимация связей включена в настройках. */
  readonly animate?: boolean;
}

function revealBlock(block: SVGGElement) {
  const viewport = block.closest<HTMLElement>("[data-flowchart-viewport]");
  if (!viewport) return;
  const box = block.getBoundingClientRect();
  const visible = viewport.getBoundingClientRect();
  if (box.left < visible.left || box.right > visible.right) {
    viewport.scrollLeft += (box.left + box.right - visible.left - visible.right) / 2;
  }
  if (box.top < visible.top || box.bottom > visible.bottom) {
    viewport.scrollTop += (box.top + box.bottom - visible.top - visible.bottom) / 2;
  }
}

function makeInteractive(
  node: SVGGElement,
  block: FlowchartSourceBlock,
  activate: BlockNavigation["onActivate"],
  signal: AbortSignal,
) {
  node.setAttribute("role", "button");
  node.setAttribute("tabindex", "0");
  const lines =
    block.startLine === block.endLine
      ? `Строка ${block.startLine}`
      : `Строки ${block.startLine}–${block.endLine}`;
  node.setAttribute("aria-label", `${lines}: ${node.textContent ?? ""}`);
  node.addEventListener("click", () => activate(block), { signal });
  node.addEventListener(
    "keydown",
    (event) => {
      if (!(blockKeys as readonly string[]).includes(event.key)) return;
      event.preventDefault();
      activate(block);
    },
    { signal },
  );
}

export function useBlockNavigation(
  paper: RefObject<HTMLDivElement | null>,
  svg: string,
  sheetIndex: number,
  navigation?: BlockNavigation,
) {
  const nodes = useRef(new Map<FlowchartSourceBlock, SVGGElement>());
  const { blocks, active, onActivate, replay = 0, animate = false } = navigation ?? {};

  useLayoutEffect(() => {
    if (!blocks || !onActivate || !paper.current) return;
    const elements = new Map(
      Array.from(paper.current.querySelectorAll<SVGGElement>("[data-block-id]"), (node) => [
        node.dataset.blockId,
        node,
      ]),
    );
    const interactive = new Map<FlowchartSourceBlock, SVGGElement>();
    const controller = new AbortController();
    for (const block of blocks) {
      if (block.sheet !== sheetIndex) continue;
      const node = elements.get(block.id);
      if (!node) continue;
      makeInteractive(node, block, onActivate, controller.signal);
      interactive.set(block, node);
    }
    nodes.current = interactive;
    return () => {
      controller.abort();
      for (const node of interactive.values()) {
        node.removeAttribute("role");
        node.removeAttribute("tabindex");
        node.removeAttribute("aria-label");
      }
      nodes.current = new Map();
    };
  }, [blocks, onActivate, paper, sheetIndex, svg]);

  useLayoutEffect(() => {
    const node = active && nodes.current.get(active);
    if (!node) return;
    node.setAttribute("data-source-selected", "");
    revealBlock(node);
    const stop = animate && !motionReduced() ? traceLinks(node) : undefined;
    return () => {
      stop?.();
      node.removeAttribute("data-source-selected");
    };
  }, [active, animate, blocks, onActivate, replay, sheetIndex, svg]);
}
