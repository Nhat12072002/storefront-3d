"use client";

import { useEffect, useMemo, useRef } from "react";

import { canDeferReveal, observeFirstEntry } from "@/components/motion/reveal-observer";
import { easeOutExpo } from "@/components/motion/tokens";
import { STORE } from "@/config/store";
import { cn } from "@/lib/utils";

const DEFAULT_DURATION_MS = 1400;

export interface CountUpProps {
  /** The figure the count ends on; it is what the server renders and screen readers hear. */
  value: number;
  /** Where the count starts. */
  from?: number;
  decimals?: number;
  durationMs?: number;
  /** Text around the number, such as "$" or " h". */
  prefix?: string;
  suffix?: string;
  className?: string;
}

/**
 * A figure that counts up the first time it scrolls into view, in the mono figure style. The final
 * value is rendered on the server and announced to screen readers; only the visible digits move.
 * Figures on screen at load and reduced-motion visitors see the final value at once.
 */
export function CountUp({
  value,
  from = 0,
  decimals = 0,
  durationMs = DEFAULT_DURATION_MS,
  prefix = "",
  suffix = "",
  className,
}: CountUpProps) {
  const digitsRef = useRef<HTMLSpanElement>(null);
  const formatter = useMemo(
    () => new Intl.NumberFormat(STORE.locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
    [decimals],
  );
  const finalText = `${prefix}${formatter.format(value)}${suffix}`;

  useEffect(() => {
    const textNode = digitsRef.current?.firstChild;
    const element = digitsRef.current;
    if (!element || !(textNode instanceof Text) || !canDeferReveal(element)) return;

    // Write into React's own text node (not textContent) so React keeps a valid reference to it.
    let lastWritten = "";
    const write = (current: number) => {
      lastWritten = `${prefix}${formatter.format(current)}${suffix}`;
      textNode.data = lastWritten;
    };
    let frameId = 0;
    write(from);

    const stopObserving = observeFirstEntry(element, () => {
      const startedAt = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - startedAt) / durationMs);
        write(from + (value - from) * easeOutExpo(progress));
        if (progress < 1) frameId = requestAnimationFrame(step);
      };
      frameId = requestAnimationFrame(step);
    });

    return () => {
      stopObserving();
      cancelAnimationFrame(frameId);
      // Restore the final figure unless React has already written a newer one.
      if (textNode.data === lastWritten) textNode.data = finalText;
    };
  }, [value, from, durationMs, prefix, suffix, formatter, finalText]);

  return (
    <span className={cn("type-figure", className)}>
      <span ref={digitsRef} aria-hidden="true">
        {finalText}
      </span>
      <span className="sr-only">{finalText}</span>
    </span>
  );
}
