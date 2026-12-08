"use client";

import { AlertCircle } from "lucide-react";
import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

type RadioInputProps = Omit<ComponentPropsWithRef<"input">, "type" | "children" | "title">;

export interface RadioProps extends RadioInputProps {
  label: ReactNode;
}

/** Native radio with a blueprint dot. Group radios with the same `name` inside a RadioGroup. */
export function Radio({ label, className, ...props }: RadioProps) {
  return (
    <label
      className={cn(
        "flex min-h-11 items-start gap-3 py-2.5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
        className,
      )}
    >
      <span className="relative mt-0.5 flex size-5 shrink-0">
        <input
          type="radio"
          className="peer size-5 appearance-none rounded-full border border-control bg-field transition-[border-color] duration-fast ease-standard hover:border-fg checked:border-accent-fill focus-visible:outline-offset-2 disabled:cursor-not-allowed"
          {...props}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-auto size-2.5 scale-0 rounded-full bg-accent-fill transition-transform duration-base ease-out peer-checked:scale-100"
        />
      </span>
      <span className="text-body text-fg">{label}</span>
    </label>
  );
}

export interface RadioCardProps extends RadioInputProps {
  title: ReactNode;
  description?: ReactNode;
  /** Right-aligned figure: a price or a delivery time. */
  aside?: ReactNode;
}

/**
 * A radio drawn as a card, for choices that need a sentence (shipping method, size with price).
 * The input stays in the accessibility tree; the card shows its focus ring and checked state.
 */
export function RadioCard({ title, description, aside, className, ...props }: RadioCardProps) {
  return (
    <label
      className={cn(
        "group relative flex items-start gap-4 rounded-xs border border-line-strong p-4 transition-[border-color,background-color] duration-base ease-standard hover:border-fg has-checked:border-accent-line has-checked:bg-accent-line/6 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
        className,
      )}
    >
      <input type="radio" className="peer sr-only" {...props} />
      <span
        aria-hidden="true"
        className="relative mt-0.5 flex size-5 shrink-0 rounded-full border border-control transition-[border-color] duration-fast group-has-checked:border-accent-fill"
      >
        <span className="m-auto size-2.5 scale-0 rounded-full bg-accent-fill transition-transform duration-base ease-out group-has-checked:scale-100" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-body font-medium text-fg">{title}</span>
        {description ? <span className="text-caption text-fg-muted">{description}</span> : null}
      </span>
      {aside ? <span className="type-figure shrink-0 text-small text-fg">{aside}</span> : null}
    </label>
  );
}

export interface RadioGroupProps {
  legend: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  isLegendHidden?: boolean;
  className?: string;
  /** Radio or RadioCard elements sharing one `name`. */
  children: ReactNode;
}

/** Fieldset + legend around radios; hint and error are announced with the group. */
export function RadioGroup({ legend, hint, error, isLegendHidden = false, className, children }: RadioGroupProps) {
  const baseId = useId();
  const hintId = hint ? `${baseId}-hint` : undefined;
  const errorId = error ? `${baseId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <fieldset aria-describedby={describedBy} className={cn("flex min-w-0 flex-col gap-2", className)}>
      <legend className={cn("mb-2 text-small font-medium text-fg", isLegendHidden && "sr-only")}>{legend}</legend>
      {children}
      {error ? (
        <p id={errorId} className="flex items-start gap-2 text-caption text-error">
          <AlertCircle {...ICON_PROPS} className="mt-px size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="text-caption text-fg-muted">
          {hint}
        </p>
      ) : null}
    </fieldset>
  );
}
