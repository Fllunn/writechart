import { useId } from "react";
import { cn } from "@/lib/utils";
import type { AppearanceSettings } from "./settings-model";

type Arrows = AppearanceSettings["custom"]["arrows"];
const modes = [
  ["gost", "Вверх и влево"],
  ["all", "На всех линиях"],
] as const;

function ArrowIcon({ all }: { readonly all: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="26"
      height="26"
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="14" cy="14" r="2" fill="currentColor" stroke="none" />
      <path d="M14 10V2m-3.5 3.5L14 2l3.5 3.5M10 14H2m3.5-3.5L2 14l3.5 3.5" />
      {all && <path d="M14 18v8m-3.5-3.5L14 26l3.5-3.5M18 14h8m-3.5-3.5L26 14l-3.5 3.5" />}
    </svg>
  );
}

interface ArrowChoiceProps {
  readonly value: Arrows;
  readonly onChange: (arrows: Arrows) => void;
}

export function ArrowChoice({ value, onChange }: ArrowChoiceProps) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-2 py-1.5">
      <span id={id}>Стрелки</span>
      <div role="radiogroup" aria-labelledby={id} className="flex gap-2">
        {modes.map(([mode, label]) => (
          <label
            key={mode}
            className={cn(
              "group relative grid size-9 place-items-center rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              mode === value
                ? "inset-ring-2 inset-ring-primary bg-accent text-primary"
                : "text-muted-foreground inset-ring inset-ring-border hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name={id}
              value={mode}
              aria-label={label}
              checked={value === mode}
              onChange={() => onChange(mode)}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <ArrowIcon all={mode === "all"} />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 bottom-full z-10 mb-1 hidden rounded-md bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background group-hover:block group-has-focus-visible:block"
            >
              {label}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
