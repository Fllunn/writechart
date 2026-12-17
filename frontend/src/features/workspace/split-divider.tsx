// Разделитель областей кода и схемы: мышь, стрелки ±2 %, Enter — 39 %, каждая область ≥ 340 px.
import { GripVertical } from "lucide-react";
import type { RefObject } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { clampRatio, ratioLimits, resetRatio } from "./split-ratio";

const keyStep = 2;

interface SplitDividerProps {
  /** Ширина области кода, % ширины области панелей. */
  readonly ratio: number;
  readonly onChange: (ratio: number) => void;
  /** id областей кода и схемы для `aria-controls`. */
  readonly controls: string;
}

const widthOf = (node: HTMLElement) => node.parentElement?.clientWidth || window.innerWidth;

function useWindowWidth() {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return [width, setWidth] as const;
}

/**
 * Клавиши и мышь вешаются на `<hr>` в эффекте: фокусируемый `separator` — виджет по ARIA,
 * а правила jsx-a11y считают его неинтерактивным.
 */
function useSeparatorInput(
  separatorRef: RefObject<HTMLHRElement | null>,
  set: (node: HTMLElement, value: number) => void,
  ratio: number,
  setMoving: (moving: boolean) => void,
) {
  const latest = useRef({ set, ratio });
  useLayoutEffect(() => {
    latest.current = { set, ratio };
  });
  useLayoutEffect(() => {
    const element = separatorRef.current;
    if (!element) return;
    element.tabIndex = 0;
    const controller = new AbortController();
    const { signal } = controller;
    element.addEventListener(
      "keydown",
      (event) => {
        const { set: apply, ratio: value } = latest.current;
        if (event.key === "ArrowLeft") apply(element, value - keyStep);
        else if (event.key === "ArrowRight") apply(element, value + keyStep);
        else if (event.key === "Enter") apply(element, resetRatio);
        else return;
        event.preventDefault();
      },
      { signal },
    );
    element.addEventListener(
      "pointerdown",
      (event) => {
        element.setPointerCapture?.(event.pointerId);
        setMoving(true);
      },
      { signal },
    );
    element.addEventListener("lostpointercapture", () => setMoving(false), { signal });
    element.addEventListener(
      "pointermove",
      (event) => {
        if (!element.hasPointerCapture?.(event.pointerId)) return;
        const box = element.parentElement?.getBoundingClientRect();
        if (!box?.width) return;
        latest.current.set(element, ((event.clientX - box.left) / box.width) * 100);
      },
      { signal },
    );
    return () => controller.abort();
  }, [separatorRef, setMoving]);
}

export function SplitDivider({ ratio, onChange, controls }: SplitDividerProps) {
  const [moving, setMoving] = useState(false);
  const [width, setWidth] = useWindowWidth();
  const limits = ratioLimits(width);
  const separatorRef = useRef<HTMLHRElement>(null);
  const set = (node: HTMLElement, value: number) => {
    const current = widthOf(node);
    setWidth(current);
    onChange(Math.round(clampRatio(value, current) * 100) / 100);
  };
  useSeparatorInput(separatorRef, set, ratio, setMoving);
  return (
    <>
      <hr
        ref={separatorRef}
        aria-label="Ширина области кода"
        aria-orientation="vertical"
        aria-controls={controls}
        aria-valuenow={Math.round(ratio)}
        aria-valuemin={Math.round(limits.min)}
        aria-valuemax={Math.round(limits.max)}
        title="Перетащите, чтобы изменить ширину. Enter вернёт исходную ширину."
        data-moving={moving}
        className="peer absolute inset-y-0 left-(--left) z-5 m-0 h-full w-3.25 -translate-x-1/2 cursor-col-resize touch-none border-0 bg-transparent select-none focus-visible:outline-none"
      />
      <span
        aria-hidden="true"
        className="group pointer-events-none absolute inset-y-0 left-(--left) z-6 grid w-3.25 -translate-x-1/2 place-items-center peer-[[inert]]:invisible"
      >
        <span className="absolute inset-y-0 left-1.25 w-0.75 bg-primary opacity-0 transition-opacity peer-hover:opacity-100 peer-focus-visible:opacity-100 peer-data-[moving=true]:opacity-100" />
        <span className="relative grid h-10.5 w-4 place-items-center rounded-md border border-[#d5dbe6] bg-white text-[#758096] shadow-sm peer-hover:border-primary peer-hover:bg-primary peer-hover:text-white peer-focus-visible:border-primary peer-focus-visible:bg-primary peer-focus-visible:text-white">
          <GripVertical className="size-3.5" />
        </span>
      </span>
    </>
  );
}
