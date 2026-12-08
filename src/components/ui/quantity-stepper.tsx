"use client";

import { Minus, Plus } from "lucide-react";
import { useState, type ChangeEvent, type KeyboardEvent } from "react";

import { useFieldControlProps } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { announce } from "@/components/ui/toast-store";
import { POLICIES } from "@/config/store";
import { clamp, cn } from "@/lib/utils";

const DEFAULT_MIN = 1;

export interface QuantityStepperProps {
  /** Controlled value. Omit to let the stepper keep its own (then use `defaultValue`). */
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  /** Defaults to the store's per-line limit (POLICIES.maxQuantityPerLine). */
  max?: number;
  /** Form field name; the value is submitted with the form. */
  name?: string;
  /** Accessible name of the number ("Quantity", or "Quantity of Sotto One" in a cart list). */
  label?: string;
  /** True while the server updates the line: the buttons pause, the number stays readable. */
  isPending?: boolean;
  isDisabled?: boolean;
  className?: string;
}

/** Minus / number / plus in one hairline box. Typing a number works; it is clamped on blur or Enter. */
export function QuantityStepper({
  value,
  defaultValue = DEFAULT_MIN,
  onValueChange,
  min = DEFAULT_MIN,
  max = POLICIES.maxQuantityPerLine,
  name,
  label = "Quantity",
  isPending = false,
  isDisabled = false,
  className,
}: QuantityStepperProps) {
  const [ownValue, setOwnValue] = useState(defaultValue);
  const [draft, setDraft] = useState<string | null>(null);
  const current = value ?? ownValue;
  const fieldProps = useFieldControlProps({});
  const isLocked = isDisabled || isPending;

  const commit = (next: number, shouldAnnounce: boolean) => {
    const clamped = clamp(Math.round(next), min, max);
    setDraft(null);
    if (clamped === current) return;
    if (value === undefined) setOwnValue(clamped);
    onValueChange?.(clamped);
    if (shouldAnnounce) announce(`${label}: ${clamped}`);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.target.value.replace(/\D/g, ""));
  };

  const commitDraft = () => {
    if (draft === null) return;
    commit(draft === "" ? current : Number(draft), false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitDraft();
    }
  };

  const buttonClasses =
    "inline-flex h-full w-11 shrink-0 items-center justify-center text-fg transition-colors duration-fast hover:bg-fg/8 disabled:cursor-not-allowed disabled:opacity-35";

  return (
    <div
      className={cn("inline-flex h-12 items-stretch self-start rounded-xs border border-control", className)}
      aria-busy={isPending || undefined}
    >
      <button
        type="button"
        className={buttonClasses}
        aria-label={`Decrease ${label.toLowerCase()}`}
        disabled={isLocked || current <= min}
        onClick={() => commit(current - 1, true)}
      >
        <Minus {...ICON_PROPS} className="size-4" />
      </button>
      <input
        {...fieldProps}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        name={name}
        aria-label={fieldProps.id ? undefined : label}
        value={draft ?? String(current)}
        disabled={isDisabled}
        readOnly={isPending}
        onChange={handleChange}
        onBlur={commitDraft}
        onKeyDown={handleKeyDown}
        className="type-figure w-12 bg-transparent text-center text-body text-fg focus-visible:outline-offset-0"
      />
      <button
        type="button"
        className={buttonClasses}
        aria-label={`Increase ${label.toLowerCase()}`}
        disabled={isLocked || current >= max}
        onClick={() => commit(current + 1, true)}
      >
        <Plus {...ICON_PROPS} className="size-4" />
      </button>
    </div>
  );
}
