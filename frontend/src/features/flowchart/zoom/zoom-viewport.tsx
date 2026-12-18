import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type Ref,
} from "react";
import { runCanvasKey } from "../canvas/canvas-shortcuts";
import { useCurrentSheet } from "../canvas/use-current-sheet";
import { ZoomControls } from "./zoom-controls";
import { buttonStep } from "./zoom-geometry";
import { useZoom, keepVisible } from "./use-zoom";

export interface ViewportHandle {
  /** Прокрутить к началу листа без смены масштаба. */
  goToSheet(index: number): void;
}

interface Props {
  onUserZoom?: (() => void) | undefined;
  paperWidth: number;
  count: number;
  children: ReactNode;
  /** Текущий лист (наибольшая видимая площадь) после прокрутки и изменения размера. */
  onCurrentSheet?: (index: number) => void;
  /** Переход к листу клавишами PgUp и PgDn. */
  onSheetKey?: (direction: 1 | -1) => void;
  /** Щелчок по холсту мимо блока. */
  onBlankClick?: () => void;
  ref?: Ref<ViewportHandle>;
}

const isBlock = (target: EventTarget) =>
  target instanceof Element && target.closest("[data-block-id][role=button]") !== null;

interface CanvasHandlers {
  readonly percent: number;
  readonly zoom: (value: number) => void;
  readonly fit: (mode: "page") => void;
  readonly onSheetKey?: (direction: 1 | -1) => void;
}

function onCanvasKey(event: KeyboardEvent, node: HTMLElement, handlers: CanvasHandlers) {
  const { percent, zoom, fit, onSheetKey } = handlers;
  const handled = runCanvasKey(event, {
    zoomStep(direction) {
      const next = buttonStep(percent, direction);
      if (next !== null) zoom(next);
    },
    fitPage: () => fit("page"),
    nextSheet: () => onSheetKey?.(1),
    previousSheet: () => onSheetKey?.(-1),
    scroll(dx, dy) {
      node.scrollLeft += dx;
      node.scrollTop += dy;
    },
  });
  if (handled) event.preventDefault();
}

export function ZoomViewport(props: Props) {
  const { paperWidth, count, children, onCurrentSheet, onSheetKey, onBlankClick, ref } = props;
  const {
    viewport: viewportRef,
    percent,
    zoom,
    fit,
    goToSheet,
  } = useZoom(count, children, props.onUserZoom);
  const current = useCurrentSheet(viewportRef, count);
  useEffect(() => onCurrentSheet?.(current), [current, onCurrentSheet]);
  useImperativeHandle(ref, () => ({ goToSheet }));

  const actionsRef = useRef({ percent, zoom, fit, onSheetKey, onBlankClick });
  useLayoutEffect(() => {
    actionsRef.current = { percent, zoom, fit, onSheetKey, onBlankClick };
  });
  // Область прокрутки фокусируется и слушает клавиши и щелчки: подписка в эффекте, как и
  // у масштаба (`listenToCanvas`), — у `section` нет интерактивной роли для обработчиков JSX.
  const active = count > 0;
  useLayoutEffect(() => {
    const node = viewportRef.current;
    if (!active || !node) return;
    node.tabIndex = 0;
    const controller = new AbortController();
    node.addEventListener("keydown", (event) => onCanvasKey(event, node, actionsRef.current), {
      signal: controller.signal,
    });
    node.addEventListener(
      "click",
      (event) => {
        if (event.target && !isBlock(event.target)) actionsRef.current.onBlankClick?.();
      },
      { signal: controller.signal },
    );
    return () => controller.abort();
  }, [active, viewportRef]);

  if (!count) return children;
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <section
        ref={viewportRef}
        onScroll={(e) => keepVisible(e.currentTarget)}
        data-flowchart-viewport=""
        aria-label="Область просмотра схемы"
        className="mb-18.75 flex min-h-0 flex-1 flex-col overflow-auto overscroll-contain p-2 [scrollbar-width:thin] [overflow-anchor:none] touch-none select-none focus-visible:-outline-offset-3 max-[760px]:mb-19.5"
      >
        <div
          className="m-auto shrink-0"
          style={{
            maxWidth: `${paperWidth}mm`,
            // Сохраняем естественный предел бумаги и разрешаем его превысить при увеличении.
            minWidth: `calc(${paperWidth}mm * var(--zoom, 1))`,
            width: `calc(${paperWidth}mm * var(--zoom, 1))`,
          }}
        >
          {children}
        </div>
      </section>
      <ZoomControls percent={percent} count={count} zoom={zoom} fit={fit} />
    </div>
  );
}
