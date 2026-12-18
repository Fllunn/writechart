// Строки диалога настроек: переключатель, выбор из вариантов, поле, счётчик.
import { Minus, Plus } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const row = "flex min-h-10 items-center justify-between gap-4 py-1.5";

interface ToggleProps {
  readonly title: string;
  readonly hint?: ReactNode;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange: (value: boolean) => void;
}

export function Toggle({ title, hint, checked, disabled = false, onChange }: ToggleProps) {
  const hintId = useId();
  return (
    <label className={cn(row, disabled ? "cursor-default" : "cursor-pointer")}>
      <span>
        <span className={cn("block leading-5", disabled && "text-muted-foreground")}>{title}</span>
        {hint && (
          <small id={hintId} className="block text-[12.5px] leading-snug text-muted-foreground">
            {hint}
          </small>
        )}
      </span>
      <Switch
        aria-label={title}
        checked={checked}
        disabled={disabled}
        aria-describedby={hint ? hintId : undefined}
        onCheckedChange={(value) => onChange(value)}
      />
    </label>
  );
}

interface ChoiceProps<T extends string> {
  readonly title: string;
  readonly value: T;
  readonly options: readonly (readonly [T, string])[];
  readonly onChange: (value: T) => void;
}

export function Choice<T extends string>({ title, value, options, onChange }: ChoiceProps<T>) {
  const id = useId();
  return (
    <div className={cn(row, "flex-wrap gap-y-1.5")}>
      <span id={id}>{title}</span>
      <div role="radiogroup" aria-labelledby={id} className="flex rounded-[9px] bg-muted p-0.5">
        {options.map(([key, label]) => (
          <label
            key={key}
            className={cn(
              "relative flex h-[30px] cursor-pointer items-center rounded-[7px] px-2.5 text-[13px] whitespace-nowrap text-muted-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
              key === value && "bg-background font-medium text-foreground shadow-xs",
            )}
          >
            <input
              type="radio"
              name={id}
              value={key}
              checked={key === value}
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={() => onChange(key)}
            />
            {label}
          </label>
        ))}
      </div>
    </div>
  );
}

interface TextFieldProps {
  readonly title: string;
  readonly value: string;
  readonly placeholder: string;
  readonly onChange: (value: string) => void;
}

export function TextField({ title, value, placeholder, onChange }: TextFieldProps) {
  return (
    <label className={cn(row, "flex-wrap gap-y-1.5")}>
      {title}
      <input
        value={value}
        placeholder={placeholder}
        maxLength={40}
        spellCheck={false}
        className="h-8 w-42 rounded-lg border bg-background px-2.5 text-[13.5px] placeholder:text-muted-foreground"
        onChange={({ currentTarget }) => onChange(currentTarget.value)}
      />
    </label>
  );
}

interface StepperProps {
  readonly title: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly unit: string;
  readonly less: string;
  readonly more: string;
  readonly onChange: (value: number) => void;
}

export function Stepper({ title, value, min, max, unit, less, more, onChange }: StepperProps) {
  const id = useId();
  return (
    <fieldset className={row} aria-labelledby={id}>
      <span id={id}>{title}</span>
      <div className="flex items-center rounded-lg border text-[13px] tabular-nums">
        <Button
          variant="ghost"
          size="icon"
          aria-label={less}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          <Minus />
        </Button>
        <output aria-live="polite" className="w-11 text-center">
          {value} {unit}
        </output>
        <Button
          variant="ghost"
          size="icon"
          aria-label={more}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          <Plus />
        </Button>
      </div>
    </fieldset>
  );
}
