import type { Drawing, Point } from "@writechart/core/flowchart";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

type DrawingViewport = Pick<DOMRectReadOnly, "x" | "y" | "width" | "height">;

interface MoveActions {
  moveBlocks(drawing: Drawing, ids: ReadonlySet<string>, delta: Point): Drawing | null;
  commitMove(previous: Drawing, next: Drawing, ids: ReadonlySet<string>): void;
}

interface GestureBase {
  readonly pointerId: number;
  readonly owner: HTMLElement;
  readonly drawing: Drawing;
  readonly inverse: DOMMatrix;
  readonly start: Point;
}

interface Drag extends GestureBase {
  readonly kind: "drag";
  readonly actions: MoveActions;
  readonly ids: ReadonlySet<string>;
  readonly viewport: DrawingViewport;
  readonly pixelWidth: number;
  readonly origin: Point;
  last: Drawing;
  pointer: Point;
  processed: Point;
  blocked: boolean;
  frame: number | null;
}

interface Marquee extends GestureBase {
  readonly kind: "marquee";
  readonly initial: ReadonlySet<string>;
}

type Gesture = Drag | Marquee;

interface Preview {
  readonly base: Drawing;
  readonly drawing: Drawing;
  readonly viewport: DrawingViewport;
  readonly pixelWidth: number;
  readonly blocked: boolean;
}

interface SelectionFrame {
  readonly base: Drawing;
  readonly ids: ReadonlySet<string>;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const noSelection: ReadonlySet<string> = new Set();
const blockSelector = "g[data-block-id]";

const clientPoint = (event: PointerEvent<HTMLElement>): Point => ({
  x: event.clientX,
  y: event.clientY,
});

function inDrawing(inverse: DOMMatrix, point: Point): Point {
  return new DOMPoint(point.x, point.y).matrixTransform(inverse);
}

function currentViewport(svg: SVGSVGElement, drawing: Drawing): DrawingViewport {
  const [x = 0, y = 0, width = drawing.width, height = drawing.height] =
    svg.getAttribute("viewBox")?.trim().split(/\s+/).map(Number) ?? [];
  return { x, y, width, height };
}

function release(gesture: Gesture): void {
  if (gesture.kind === "drag" && gesture.frame !== null) cancelAnimationFrame(gesture.frame);
  if (gesture.owner.hasPointerCapture?.(gesture.pointerId)) {
    gesture.owner.releasePointerCapture(gesture.pointerId);
  }
}

function moveTo(drag: Drag, pointer: Point): void {
  if (pointer.x === drag.processed.x && pointer.y === drag.processed.y) return;
  drag.processed = pointer;
  const point = inDrawing(drag.inverse, pointer);
  const next = drag.actions.moveBlocks(drag.drawing, drag.ids, {
    x: point.x - drag.origin.x,
    y: point.y - drag.origin.y,
  });
  drag.blocked = next === null;
  if (next) drag.last = next;
}

function selectionFrame(gesture: Marquee, pointer: Point): SelectionFrame | null {
  const width = Math.abs(pointer.x - gesture.start.x);
  const height = Math.abs(pointer.y - gesture.start.y);
  if (Math.max(width, height) < 3) return null;

  const start = inDrawing(gesture.inverse, gesture.start);
  const end = inDrawing(gesture.inverse, pointer);
  const [left, right] = [Math.min(start.x, end.x), Math.max(start.x, end.x)];
  const [top, bottom] = [Math.min(start.y, end.y), Math.max(start.y, end.y)];
  const ids = new Set(gesture.initial);
  for (const shape of gesture.drawing.shapes) {
    if (
      shape.x >= left &&
      shape.x + shape.width <= right &&
      shape.y >= top &&
      shape.y + shape.height <= bottom
    ) {
      ids.add(shape.id);
    }
  }
  const rect = gesture.owner.getBoundingClientRect();
  return {
    base: gesture.drawing,
    ids,
    left:
      Math.min(pointer.x, gesture.start.x) -
      rect.left -
      gesture.owner.clientLeft +
      gesture.owner.scrollLeft,
    top:
      Math.min(pointer.y, gesture.start.y) -
      rect.top -
      gesture.owner.clientTop +
      gesture.owner.scrollTop,
    width,
    height,
  };
}

export function useFlowchartGestures(
  drawing: Drawing | null,
  revision: number | null,
  stale: boolean,
  actions?: MoveActions,
) {
  const active = actions && !stale ? drawing : null;
  const gesture = useRef<Gesture | null>(null);
  const [selection, setSelection] = useState<{
    readonly revision: number | null;
    readonly ids: ReadonlySet<string>;
  } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [frame, setFrame] = useState<SelectionFrame | null>(null);
  const currentPreview = preview?.base === active ? preview : null;
  const currentFrame = frame?.base === active ? frame : null;
  const selected = active
    ? (currentFrame?.ids ?? (selection?.revision === revision ? selection.ids : noSelection))
    : noSelection;

  const dispose = useCallback(() => {
    const current = gesture.current;
    gesture.current = null;
    if (current) release(current);
  }, []);

  const clearGesture = useCallback(() => {
    dispose();
    setPreview(null);
    setFrame(null);
  }, [dispose]);

  useEffect(() => dispose, [active, dispose]);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key !== "Escape") return;
      clearGesture();
      setSelection(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearGesture]);

  function onPointerDown(event: PointerEvent<HTMLElement>): void {
    if (
      !active ||
      !actions ||
      gesture.current ||
      event.pointerType !== "mouse" ||
      event.button !== 0
    )
      return;
    const svg = event.currentTarget.querySelector("svg");
    const inverse = svg?.getScreenCTM()?.inverse();
    if (!svg || !inverse) return;
    const target = event.target instanceof Element ? event.target.closest(blockSelector) : null;
    const id = target?.getAttribute("data-block-id");
    const extend = event.ctrlKey || event.metaKey;
    if (id && extend) {
      const ids = new Set(selected);
      if (!ids.delete(id)) ids.add(id);
      setSelection({ revision, ids });
      event.preventDefault();
      return;
    }

    const start = clientPoint(event);
    const base = {
      pointerId: event.pointerId,
      owner: event.currentTarget,
      drawing: active,
      inverse,
      start,
    };
    if (id) {
      const ids = selected.has(id) ? selected : new Set([id]);
      setSelection({ revision, ids });
      gesture.current = {
        ...base,
        kind: "drag",
        actions,
        ids,
        viewport: currentViewport(svg, active),
        pixelWidth: svg.getBoundingClientRect().width,
        origin: inDrawing(inverse, start),
        pointer: start,
        processed: start,
        last: active,
        blocked: false,
        frame: null,
      };
    } else {
      gesture.current = { ...base, kind: "marquee", initial: extend ? selected : noSelection };
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  function onPointerMove(event: PointerEvent<HTMLElement>): void {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId || current.drawing !== active) return;
    const pointer = clientPoint(event);
    if (current.kind === "marquee") {
      setFrame(selectionFrame(current, pointer));
      return;
    }
    current.pointer = pointer;
    if (current.frame !== null) return;
    current.frame = requestAnimationFrame(() => {
      current.frame = null;
      if (gesture.current !== current) return;
      moveTo(current, current.pointer);
      setPreview({
        base: current.drawing,
        drawing: current.last,
        viewport: current.viewport,
        pixelWidth: current.pixelWidth,
        blocked: current.blocked,
      });
    });
  }

  function onPointerUp(event: PointerEvent<HTMLElement>): void {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.drawing === active) {
      const pointer = clientPoint(event);
      if (current.kind === "drag") {
        moveTo(current, pointer);
        current.actions.commitMove(current.drawing, current.last, current.ids);
      } else {
        setSelection({ revision, ids: selectionFrame(current, pointer)?.ids ?? noSelection });
      }
    }
    clearGesture();
  }

  function onPointerCancel(event: PointerEvent<HTMLElement>): void {
    if (gesture.current?.pointerId === event.pointerId) clearGesture();
  }

  return {
    selected,
    preview: currentPreview,
    frame: currentFrame,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
  };
}
