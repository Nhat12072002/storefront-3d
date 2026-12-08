"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

import { formatCount } from "./filter-options";

export interface FilterPopoverProps {
  /** Name of the group ("Brand"); the trigger's visible label. */
  label: string;
  /** Values in force in this group; shown as a blueprint figure on the trigger. */
  activeCount?: number;
  /** Current value written after the label ("Featured"), for single-choice groups such as sort. */
  valueLabel?: string;
  /** Which edge of the trigger the panel lines up with. */
  align?: "start" | "end";
  /** Panel width class. */
  panelClassName?: string;
  children: ReactNode;
}

/**
 * One cell of the desktop filter bar: a disclosure button and the panel it opens under the bar.
 * Escape closes it and returns focus to the trigger; a press outside or tabbing away closes it too.
 * Choices inside apply at once, so the panel has no footer.
 */
export function FilterPopover({
  label,
  activeCount = 0,
  valueLabel,
  align = "start",
  panelClassName,
  children,
}: FilterPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const root = rootRef.current;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !root?.contains(event.target)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      triggerRef.current?.focus();
    };
    const handleFocusIn = (event: FocusEvent) => {
      if (event.target instanceof Node && !root?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("focusin", handleFocusIn);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("focusin", handleFocusIn);
    };
  }, [isOpen]);

  return (
    <div ref={rootRef} className="relative flex">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={() => setIsOpen((open) => !open)}
        className={cn(
          "group/trigger type-label relative flex min-h-13 items-center gap-2.5 px-5 whitespace-nowrap transition-colors duration-base ease-standard hover:bg-fg/5 focus-visible:outline-offset-[-2px] aria-expanded:bg-fg/5",
          activeCount > 0 ? "text-fg" : "text-fg-muted hover:text-fg aria-expanded:text-fg",
        )}
      >
        <span>{label}</span>
        {valueLabel ? <span className="text-fg normal-case tracking-normal">{valueLabel}</span> : null}
        {activeCount > 0 ? (
          <span className="type-figure text-accent">
            <span className="sr-only">, </span>
            {formatCount(activeCount)}
            <span className="sr-only"> selected</span>
          </span>
        ) : null}
        <ChevronDown
          {...ICON_PROPS}
          className="size-3.5 transition-transform duration-slow ease-out group-aria-expanded/trigger:rotate-180"
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-5 bottom-0 h-px origin-left scale-x-0 bg-accent-line transition-transform duration-slow ease-out group-aria-expanded/trigger:scale-x-100"
        />
      </button>
      {isOpen ? (
        <div
          id={panelId}
          role="group"
          aria-label={label}
          data-lenis-prevent=""
          className={cn(
            "ground-stone absolute top-[calc(100%+1px)] z-overlay max-h-[min(32rem,70dvh)] overflow-y-auto overscroll-contain border border-line p-6 transition-[opacity,translate] duration-base ease-out starting:-translate-y-1 starting:opacity-0",
            align === "end" ? "right-0" : "left-0",
            panelClassName ?? "w-80",
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
