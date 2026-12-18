import type { Point } from "./zoom-geometry";

type Zoom = (value: number, point: Point) => void;

/** Сдвиг мыши, после которого нажатие становится перемещением полотна, px. */
export const dragThreshold = 5;
function relative(node: HTMLElement, event: MouseEvent) {
  const box = node.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

function wheelHandler(node: HTMLElement, percent: () => number, zoom: Zoom) {
  return (event: WheelEvent) => {
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientHeight : 1;
    const dy = event.deltaY * unit;
    if (event.ctrlKey) {
      event.preventDefault();
      // Небольшие непрерывные дельты трекпада передают плавный жест.
      const step = Math.abs(dy) < 10 ? dy : Math.sign(dy) * 10;
      zoom(percent() - step, relative(node, event));
    } else if (event.shiftKey && dy) {
      event.preventDefault();
      node.scrollLeft += dy;
    }
  };
}

function gesture(points: Point[]) {
  const [a, b = a] = points;
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    span: Math.hypot(a.x - b.x, a.y - b.y),
  };
}

/** Щелчок после перемещения левой кнопкой гасится: блок под указателем не выделяется. */
function swallowClick(event: MouseEvent, afterDrag: boolean) {
  if (afterDrag) {
    event.preventDefault();
    event.stopPropagation();
  }
  return false;
}

function startsPan(event: PointerEvent) {
  if (event.target instanceof Element && event.target.closest("button")) return false;
  if (event.pointerType === "touch") return true;
  if (event.button !== 1) return event.button === 0 || event.button === 2;
  // Не даём браузеру включить автопрокрутку при нажатии колёсика.
  event.preventDefault();
  return (event.buttons & 4) !== 0;
}

function zoomGestures(
  node: HTMLElement,
  percent: () => number,
  zoom: Zoom,
  completion?: () => undefined | (() => void),
) {
  let timer: number | undefined;
  let pinch: (() => void) | undefined;
  function change(value: number, point: Point) {
    const previous = percent();
    zoom(value, point);
    return previous !== percent() ? completion?.() : undefined;
  }
  const wheel = wheelHandler(node, percent, (value, point) => {
    const done = change(value, point);
    if (!done) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(done, 180);
  });

  return {
    wheel,
    scale: (value: number, point: Point) => {
      pinch = change(value, point) ?? pinch;
    },
    release: () => {
      pinch?.();
      pinch = undefined;
    },
    dispose: () => window.clearTimeout(timer),
  };
}

function beginPan(node: HTMLElement, event: PointerEvent, points: Map<number, Point>) {
  if (!startsPan(event)) return;
  if (event.pointerType === "mouse") node.dataset.panning = "";
  const left = event.pointerType !== "touch" && event.button === 0;
  const target = event.target instanceof Element ? event.target : null;
  points.set(event.pointerId, relative(node, event));
  // Касание блока и щелчок левой кнопкой должны оставить обычный click на SVG-элементе:
  // левая кнопка захватывает указатель, только когда начато перемещение.
  if (left) return event.pointerId;
  if (event.pointerType !== "touch" || !target?.closest("[data-block-id][role=button]")) {
    node.setPointerCapture(event.pointerId);
  }
}
export function listenToCanvas(
  node: HTMLElement,
  percent: () => number,
  zoom: Zoom,
  completion?: () => undefined | (() => void),
) {
  const input = zoomGestures(node, percent, zoom, completion);
  const points = new Map<number, Point>();
  let dragged = false;
  /** Перемещение левой кнопкой: следующий щелчок гасится, блок не выделяется. */
  let leftDrag = false;
  /** Указатель нажат левой кнопкой мыши и ещё не захвачен. */
  let leftPointer: number | undefined;
  const controller = new AbortController();
  const { signal } = controller;
  node.addEventListener("wheel", input.wheel, { passive: false, signal });
  node.addEventListener(
    "pointerdown",
    (event) => {
      dragged = false;
      leftDrag = false;
      leftPointer = beginPan(node, event, points);
    },
    { signal },
  );
  node.addEventListener(
    "pointermove",
    (event) => {
      if (!points.has(event.pointerId)) return;
      const before = gesture([...points.values()]);
      const point = relative(node, event);
      if (
        event.pointerType !== "touch" &&
        !dragged &&
        Math.hypot(point.x - before.center.x, point.y - before.center.y) <= dragThreshold
      )
        return;
      points.set(event.pointerId, point);
      const after = gesture([...points.values()]);
      if (event.pointerType !== "touch") {
        if (!dragged && leftPointer === event.pointerId) {
          leftDrag = true;
          node.setPointerCapture(event.pointerId);
        }
        dragged = true;
      }
      if (before.span && after.span !== before.span)
        input.scale((percent() * after.span) / before.span, before.center);
      node.scrollLeft += before.center.x - after.center.x;
      node.scrollTop += before.center.y - after.center.y;
    },
    { signal },
  );
  function release(event: PointerEvent) {
    if (points.delete(event.pointerId) && points.size < 2) {
      input.release();
    }
    if (event.pointerType === "mouse") delete node.dataset.panning;
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    node.addEventListener(type, release, { signal });
  }
  node.addEventListener("click", (event) => (leftDrag = swallowClick(event, leftDrag)), {
    capture: true,
    signal,
  });
  node.addEventListener(
    "contextmenu",
    (event) => {
      if (dragged) event.preventDefault();
      dragged = false;
    },
    { signal },
  );
  return () => {
    delete node.dataset.panning;
    input.dispose();
    controller.abort();
  };
}
