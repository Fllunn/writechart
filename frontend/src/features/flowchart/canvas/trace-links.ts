// Анимация связей выделенного блока на WAAPI: вспышка фигуры и прорисовка выходящих линий
// по пометкам `data-from` ядра. Клоны линий удаляются после окончания (design, решение 6).
import { reducedMotionQuery } from "@/lib/use-media-query";

const durations = {
  short: { line: 290, shape: 280 },
  long: { line: 440, shape: 530 },
} as const;
const fadeMs = 240;
const delayMs = 60;

export const traceClass = "flowchart-trace";

export const motionReduced = () =>
  typeof window.matchMedia === "function" && window.matchMedia(reducedMotionQuery).matches;

function outgoing(block: SVGGElement): SVGPathElement[] {
  const svg = block.ownerSVGElement;
  const id = block.dataset.blockId;
  if (!svg || id === undefined) return [];
  return Array.from(svg.querySelectorAll<SVGPathElement>("path[data-from]")).filter(
    (path) => path.dataset.from === id,
  );
}

function drawLine(path: SVGPathElement, duration: number) {
  const trace = path.cloneNode(false) as SVGPathElement;
  trace.removeAttribute("data-from");
  trace.removeAttribute("data-to");
  trace.classList.add(traceClass);
  trace.setAttribute("aria-hidden", "true");
  const length = typeof path.getTotalLength === "function" ? path.getTotalLength() : 0;
  trace.style.strokeDasharray = String(length);
  path.parentNode?.append(trace);
  if (typeof trace.animate !== "function") {
    trace.remove();
    return undefined;
  }
  const total = delayMs + duration + fadeMs;
  const animation = trace.animate(
    [
      { strokeDashoffset: length, opacity: 1 },
      { strokeDashoffset: length, opacity: 1, offset: delayMs / total },
      { strokeDashoffset: 0, opacity: 1, offset: (delayMs + duration) / total },
      { strokeDashoffset: 0, opacity: 0 },
    ],
    { duration: total, easing: "ease-out", fill: "forwards" },
  );
  const remove = () => trace.remove();
  animation.finished.then(remove, remove);
  return { trace, animation };
}

/** Запустить анимацию блока; возвращает отмену (останавливает и удаляет следы). */
export function traceLinks(block: SVGGElement, long = false): () => void {
  const timing = durations[long ? "long" : "short"];
  const shape = block.querySelector<SVGElement>(":scope > g:first-child > :first-child");
  const flash =
    shape && typeof shape.animate === "function"
      ? shape.animate([{ fill: long ? "#adc2ff" : "#c7d7ff" }, { fill: "#e3ebff" }], {
          duration: timing.shape,
          easing: "ease-out",
        })
      : undefined;
  const lines = outgoing(block).flatMap((path) => drawLine(path, timing.line) ?? []);
  return () => {
    flash?.cancel();
    for (const { trace, animation } of lines) {
      animation.cancel();
      trace.remove();
    }
  };
}
