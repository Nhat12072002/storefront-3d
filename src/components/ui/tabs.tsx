"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface TabItem {
  value: string;
  label: ReactNode;
  content: ReactNode;
}

export interface TabsProps {
  items: readonly TabItem[];
  /** Accessible name of the tab list ("Product details"). */
  label: string;
  defaultValue?: string;
  /** Controlled value; pair with onValueChange. */
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}

const KEY_STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

function tabId(baseId: string, value: string): string {
  return `${baseId}-tab-${value}`;
}

function panelId(baseId: string, value: string): string {
  return `${baseId}-panel-${value}`;
}

/** Index of the tab a key moves to (arrows wrap, Home and End jump), or null for other keys. */
function nextIndex(key: string, index: number, count: number): number | null {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const step = KEY_STEPS[key];
  return step === undefined ? null : (index + step + count) % count;
}

/**
 * Tabs with automatic activation (arrow keys select), roving tab index and a blueprint indicator
 * that slides under the active tab. Panels stay in the DOM (`hidden`), so their text is indexable.
 */
export function Tabs({ items, label, defaultValue, value, onValueChange, className }: TabsProps) {
  const baseId = useId();
  const [ownValue, setOwnValue] = useState(defaultValue ?? items[0]?.value ?? "");
  const active = value ?? ownValue;
  const listRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);

  // The indicator is positioned from the active tab's box, written to the DOM to avoid a second render.
  useLayoutEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    const tab = list?.querySelector<HTMLElement>(`[aria-selected="true"]`);
    if (!list || !indicator || !tab) return;
    const place = () => {
      indicator.style.width = `${tab.offsetWidth}px`;
      indicator.style.transform = `translateX(${tab.offsetLeft}px)`;
    };
    place();
    if (indicator.dataset.ready === undefined) {
      // Commit the first position before transitions switch on, so the indicator does not slide in from 0.
      indicator.getBoundingClientRect();
      indicator.dataset.ready = "";
    }
    const observer = new ResizeObserver(place);
    observer.observe(list);
    return () => observer.disconnect();
  }, [active]);

  const select = (next: string) => {
    if (value === undefined) setOwnValue(next);
    onValueChange?.(next);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target = nextIndex(event.key, index, items.length);
    const item = target === null ? undefined : items[target];
    if (!item) return;
    event.preventDefault();
    select(item.value);
    document.getElementById(tabId(baseId, item.value))?.focus();
  };

  return (
    <div className={className}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        className="relative flex gap-8 overflow-x-auto border-b border-line [scrollbar-width:none]"
      >
        {items.map((item, index) => {
          const isActive = item.value === active;
          return (
            <button
              key={item.value}
              id={tabId(baseId, item.value)}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={panelId(baseId, item.value)}
              tabIndex={isActive ? 0 : -1}
              onClick={() => select(item.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                "min-h-11 shrink-0 py-3 text-small font-medium whitespace-nowrap transition-colors duration-base focus-visible:outline-offset-0",
                isActive ? "text-fg" : "text-fg-muted hover:text-fg",
              )}
            >
              {item.label}
            </button>
          );
        })}
        <span
          ref={indicatorRef}
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-0.5 bg-accent-line data-ready:transition-[transform,width] data-ready:duration-slow data-ready:ease-out"
        />
      </div>
      {items.map((item) => (
        <div
          key={item.value}
          id={panelId(baseId, item.value)}
          role="tabpanel"
          aria-labelledby={tabId(baseId, item.value)}
          hidden={item.value !== active}
          tabIndex={0}
          className="animate-fade pt-8 focus-visible:outline-offset-4"
        >
          {item.content}
        </div>
      ))}
    </div>
  );
}
