import { useEffect, useRef, useState } from "react";
import { ChevronDown, Maximize, Minus, Plus } from "lucide-react";
import { buttonStep, presets, type Fit } from "./zoom-geometry";

interface Props {
  percent: number;
  count: number;
  zoom: (value: number) => void;
  fit: (mode: Fit) => void;
}
const button =
  "inline-flex h-9 items-center justify-center rounded-lg hover:bg-slate-100 focus-visible:outline-blue-600 disabled:opacity-35 disabled:hover:bg-transparent";
function moveFocus(event: React.KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  const items = Array.from(event.currentTarget.querySelectorAll("button"));
  const direction = event.key === "ArrowDown" ? 1 : -1;
  const index = items.indexOf(event.target as HTMLButtonElement);
  items[(index + direction + items.length) % items.length].focus();
}

function ZoomChoices({ percent, count, zoom, fit }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    choices.current?.querySelector("button")?.focus();
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  const options = [
    { label: "По ширине", run: () => fit("width") },
    ...(count > 1 ? [{ label: "Вписать все листы", run: () => fit("all") }] : []),
    ...presets.map((value) => ({ label: value + "%", run: () => zoom(value) })),
  ];
  return (
    <div
      ref={root}
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Масштаб ${Math.round(percent)}%`}
        className={button + " w-[4.5rem] gap-1 tabular-nums"}
        onClick={() => setOpen(!open)}
      >
        {Math.round(percent)}%<ChevronDown size={14} />
      </button>
      {open && (
        <div
          role="menu"
          tabIndex={-1}
          aria-label="Масштаб"
          ref={choices}
          className="absolute -left-8 bottom-full mb-2 max-h-[min(50dvh,22rem)] w-44 overflow-y-auto rounded-xl border bg-white p-1 shadow-lg"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              // Escape закрывает только меню: развёрнутая схема остаётся развёрнутой.
              e.preventDefault();
              close();
            } else moveFocus(e);
          }}
        >
          {options.map(({ label, run }) => (
            <button
              type="button"
              role="menuitem"
              key={label}
              className="block w-full rounded-md px-3 py-1.5 text-left hover:bg-slate-100 focus:bg-blue-50 focus:outline-none"
              onClick={() => {
                run();
                close();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ZoomControls(props: Props) {
  const down = buttonStep(props.percent, -1);
  const up = buttonStep(props.percent, 1);
  return (
    <fieldset
      aria-label="Масштаб схемы"
      data-tour-target="zoom"
      className="absolute bottom-5.75 left-1/2 flex w-fit -translate-x-1/2 items-center gap-px rounded-xl border border-[#dfe3ed] bg-white p-1.25 text-[13.5px] font-medium text-[#323b4e] shadow-float max-[760px]:bottom-4.25"
    >
      <button
        type="button"
        aria-label="Уменьшить"
        className={button + " w-8"}
        disabled={down === null}
        onClick={() => down !== null && props.zoom(down)}
      >
        <Minus size={16} />
      </button>
      <ZoomChoices {...props} />
      <button
        type="button"
        aria-label="Увеличить"
        className={button + " w-8"}
        disabled={up === null}
        onClick={() => up !== null && props.zoom(up)}
      >
        <Plus size={16} />
      </button>
      <span className="mx-1 h-5 border-l" />
      <button type="button" className={button + " gap-2 px-2"} onClick={() => props.fit("page")}>
        <Maximize size={16} />
        Вписать
      </button>
    </fieldset>
  );
}
