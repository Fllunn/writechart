import { useLayoutEffect, useRef, type ReactNode } from "react";
import { position } from "./placement";
import "./tour-card.css";

// Блокируем соседние ветви DOM, сохраняя исходный inert скрытых вкладок.
function isolate(allowed: HTMLElement[]) {
  // Портал подтверждения замены кода расположен вне рабочего экрана.
  const workspace = allowed[0]?.parentElement;
  const hidden = new Set<HTMLElement>();
  for (const node of allowed) {
    let current = node;
    while (current !== workspace && current !== document.body && current.parentElement) {
      for (const sibling of current.parentElement.children) {
        if (
          sibling instanceof HTMLElement &&
          !allowed.some((el) => sibling.contains(el)) &&
          !sibling.hasAttribute("inert")
        ) {
          sibling.setAttribute("inert", "");
          hidden.add(sibling);
        }
      }
      current = current.parentElement;
    }
  }
  return () => hidden.forEach((node) => node.removeAttribute("inert"));
}

// Tab из меню ведёт к карточке, стрелки остаются у Base UI.
function connectMenu(menu: HTMLElement, card: HTMLElement) {
  function onKey(event: KeyboardEvent) {
    if (event.key !== "Tab") return;
    const buttons = card.querySelectorAll("button");
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const focused = document.activeElement;
    if (menu.contains(focused)) {
      (event.shiftKey ? last : first)?.focus();
    } else if (event.shiftKey ? focused === first : focused === last) {
      menu.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }
  document.addEventListener("keydown", onKey, true);
  return () => document.removeEventListener("keydown", onKey, true);
}

function watchTarget(targetId: string, trigger: HTMLElement | null, attach: () => void) {
  const mutations = new MutationObserver(attach);
  if (targetId === "zoom") {
    const chart = document.getElementById("chart-pane");
    if (chart) mutations.observe(chart, { childList: true, subtree: true });
  }
  if (trigger) mutations.observe(trigger, { attributes: true, attributeFilter: ["aria-expanded"] });
  const layer = document.getElementById("popup-layer");
  if (layer)
    mutations.observe(layer, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-open"],
    });
  return mutations;
}

export function TourLayer({
  children,
  targetId,
  docked,
}: {
  readonly children: ReactNode;
  readonly targetId: string;
  readonly docked: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const card = box.current!;
    const ring = frame.current!;
    const findTarget = () =>
      document.querySelector<HTMLElement>(`[data-tour-target="${targetId}"]`) ??
      document.getElementById(targetId);
    let release: (() => void) | undefined;
    function attach() {
      release?.();
      const trigger = findTarget();
      const menu = document.querySelector<HTMLElement>("[data-guided-menu][data-open]");
      // Base UI меняет transform списка при открытии. Внешний Positioner уже имеет итоговый размер.
      const goal = menu?.parentElement ?? menu ?? trigger;
      if (!menu) trigger?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      const canvas =
        targetId === "zoom"
          ? document.querySelector<HTMLElement>("#chart-pane [data-flowchart-viewport]")
          : null;
      const restore = isolate([card, trigger, menu, canvas].filter((el) => el !== null));
      const disconnect = menu ? connectMenu(menu, card) : undefined;
      const measure = () => position(card, ring, goal, targetId);
      measure();
      const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
      observer?.observe(card);
      if (goal) observer?.observe(goal);
      menu?.addEventListener("animationend", measure);
      window.addEventListener("resize", measure);
      window.addEventListener("scroll", measure, true);
      release = () => {
        disconnect?.();
        observer?.disconnect();
        menu?.removeEventListener("animationend", measure);
        window.removeEventListener("resize", measure);
        window.removeEventListener("scroll", measure, true);
        restore();
      };
    }
    attach();
    const mutations = watchTarget(targetId, findTarget(), attach);
    card.querySelector<HTMLElement>("[data-tour-next]")?.focus({ preventScroll: true });
    return () => {
      mutations.disconnect();
      release?.();
    };
  }, [targetId]);
  return (
    <>
      <div
        aria-hidden="true"
        ref={frame}
        data-testid="tour-frame"
        data-tour-frame=""
        className="pointer-events-none fixed z-[55] rounded-lg border-2 border-primary shadow-[0_0_0_200vmax_rgba(15,23,42,0.35)]"
      />
      <div
        ref={box}
        className={`tour-bubble z-[60] max-w-[calc(100vw-24px)] ${docked ? "mx-auto mt-4 mb-3 shrink-0" : "fixed"}`}
      >
        <div className="max-h-[calc(100dvh-24px)] overflow-auto rounded-2xl">{children}</div>
      </div>
    </>
  );
}
