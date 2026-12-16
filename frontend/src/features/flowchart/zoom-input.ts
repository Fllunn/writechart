import type { Point } from "./zoom-geometry";

type Zoom = (value: number, point: Point) => void;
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

export function listenToCanvas(node: HTMLElement, percent: () => number, zoom: Zoom) {
  const points = new Map<number, Point>();
  let dragged = false;
  const controller = new AbortController();
  const { signal } = controller;
  node.addEventListener("wheel", wheelHandler(node, percent, zoom), { passive: false, signal });
  node.addEventListener(
    "pointerdown",
    (event) => {
      dragged = false;
      if (event.pointerType !== "touch" && event.button !== 2) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("button")) return;
      points.set(event.pointerId, relative(node, event));
      // Касание блока должно оставить обычный click на его SVG-элементе.
      if (event.pointerType !== "touch" || !target?.closest("[data-block-id][role=button]")) {
        node.setPointerCapture(event.pointerId);
      }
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
        Math.hypot(point.x - before.center.x, point.y - before.center.y) < 4
      )
        return;
      points.set(event.pointerId, point);
      const after = gesture([...points.values()]);
      if (event.pointerType !== "touch") {
        dragged = true;
        node.style.cursor = "grabbing";
      }
      if (before.span && after.span !== before.span)
        zoom((percent() * after.span) / before.span, before.center);
      node.scrollLeft += before.center.x - after.center.x;
      node.scrollTop += before.center.y - after.center.y;
    },
    { signal },
  );
  function release(event: PointerEvent) {
    points.delete(event.pointerId);
    node.style.cursor = "";
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    node.addEventListener(type, release, { signal });
  }
  node.addEventListener(
    "contextmenu",
    (event) => {
      if (dragged) event.preventDefault();
      dragged = false;
    },
    { signal },
  );
  return () => controller.abort();
}
