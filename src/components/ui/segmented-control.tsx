"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface SegmentedOption<V extends string> {
  value: V;
  /** What the option shows: a word or two, or a swatch (then give `name`). */
  label: ReactNode;
  /** Accessible name when the label does not say it all ("33⅓ rpm" for "33⅓", the colour of a swatch). */
  name?: string;
}

export type SegmentedAppearance = "text" | "swatch";

export interface SegmentedControlProps<V extends string> {
  /** Names the group, shown as a mono label ("Platter speed", "Finish"). */
  legend: string;
  /** Classes of the legend line (legend and aside): `sr-only` where the context already says it. It still names the group. */
  legendClassName?: string;
  /** Shown after the legend, outside the group's name: the chosen colour's name. */
  aside?: ReactNode;
  options: readonly SegmentedOption<V>[];
  value: V;
  onChange: (value: V) => void;
  /** text: words in a hairline track, the chosen one filled; swatch: round 44 px targets around a Swatch. */
  appearance?: SegmentedAppearance;
  className?: string;
}

const NEXT_KEYS = new Set(["ArrowRight", "ArrowDown"]);
const PREVIOUS_KEYS = new Set(["ArrowLeft", "ArrowUp"]);

const OPTION_CLASSES: Record<SegmentedAppearance, string> = {
  text: "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3.5 type-label text-fg-muted transition-[background-color,color] duration-fast ease-standard hover:text-fg aria-checked:bg-fg aria-checked:text-ground",
  swatch: "inline-flex size-11 items-center justify-center rounded-full",
};

const TRACK_CLASSES: Record<SegmentedAppearance, string> = {
  text: "inline-flex items-center rounded-full border border-line-strong p-px",
  swatch: "-mx-1.5 inline-flex items-center",
};

/**
 * A small set of exclusive choices (the APG radio group pattern): one tab stop for the group, the
 * arrow keys move the choice and the focus together, Home and End jump to the ends, and the
 * chosen option carries aria-checked. Every option is at least 44 px square. Words or swatches;
 * a swatch option needs `name`, since the swatch only draws the colour.
 */
export function SegmentedControl<V extends string>({
  legend,
  legendClassName,
  aside,
  options,
  value,
  onChange,
  appearance = "text",
  className,
}: SegmentedControlProps<V>) {
  const legendId = useId();
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const checkedIndex = Math.max(
    options.findIndex((option) => option.value === value),
    0,
  );

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    optionRefs.current[index]?.focus();
    if (option.value !== value) onChange(option.value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = options.length - 1;
    let next: number | null = null;
    if (NEXT_KEYS.has(event.key)) next = index === last ? 0 : index + 1;
    else if (PREVIOUS_KEYS.has(event.key)) next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    if (next === null) return;
    event.preventDefault();
    choose(next);
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", className)}>
      <p className={cn("flex items-baseline gap-2 type-label text-fg-muted", legendClassName)}>
        <span id={legendId}>{legend}</span>
        {aside ? <span className="text-fg">{aside}</span> : null}
      </p>
      <div role="radiogroup" aria-labelledby={legendId} className={TRACK_CLASSES[appearance]}>
        {options.map((option, index) => {
          const isChecked = index === checkedIndex;
          return (
            <button
              key={option.value}
              ref={(node) => {
                optionRefs.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={isChecked}
              aria-label={option.name}
              tabIndex={isChecked ? 0 : -1}
              onClick={() => choose(index)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={OPTION_CLASSES[appearance]}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
