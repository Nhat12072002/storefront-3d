"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";

import { formatMoney, type Money } from "@/lib/money";
import { clamp, cn } from "@/lib/utils";

/** The slider moves in $10 steps: finer steps add nothing to a price filter. */
export const PRICE_STEP_CENTS = 1000;
/** Wait this long after the last movement before the listing follows (dragging, arrow keys). */
const COMMIT_DELAY_MS = 450;
const PERCENT = 100;

export interface PriceRangeProps {
  /** Lowest and highest price in the current listing, cents. */
  bounds: { min: Money; max: Money };
  minPrice: Money | undefined;
  maxPrice: Money | undefined;
  /** Called once the shopper has settled on a range. An end at its bound is sent as undefined (no limit). */
  onCommit: (range: { minPrice: Money | undefined; maxPrice: Money | undefined }) => void;
}

/** Slider bounds snapped outward to whole steps, so the extremes are always reachable. */
export function priceScale(bounds: { min: Money; max: Money }): { floor: Money; ceil: Money } {
  return {
    floor: Math.floor(bounds.min / PRICE_STEP_CENTS) * PRICE_STEP_CENTS,
    ceil: Math.ceil(bounds.max / PRICE_STEP_CENTS) * PRICE_STEP_CENTS,
  };
}

/** True when the listing spans enough prices for a slider to mean anything. */
export function hasPriceSpread(bounds: { min: Money; max: Money }): boolean {
  const { floor, ceil } = priceScale(bounds);
  return ceil - floor >= PRICE_STEP_CENTS * 2;
}

/** Native range thumbs drawn like the dot of an annotation: a blueprint ring around a stone core. */
const RANGE_CLASSES = cn(
  "pointer-events-none absolute inset-0 m-0 h-full w-full appearance-none bg-transparent focus-visible:outline-none",
  "[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-accent-line [&::-webkit-slider-thumb]:bg-accent-line [&::-webkit-slider-thumb]:shadow-[inset_0_0_0_5px_var(--color-ground)] [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:duration-base active:[&::-webkit-slider-thumb]:cursor-grabbing active:[&::-webkit-slider-thumb]:scale-110",
  "[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-accent-line [&::-moz-range-thumb]:bg-accent-line [&::-moz-range-thumb]:shadow-[inset_0_0_0_5px_var(--color-ground)]",
  "focus-visible:[&::-webkit-slider-thumb]:outline-2 focus-visible:[&::-webkit-slider-thumb]:outline-offset-2 focus-visible:[&::-webkit-slider-thumb]:outline-ring focus-visible:[&::-webkit-slider-thumb]:outline-solid",
  "focus-visible:[&::-moz-range-thumb]:outline-2 focus-visible:[&::-moz-range-thumb]:outline-offset-2 focus-visible:[&::-moz-range-thumb]:outline-ring focus-visible:[&::-moz-range-thumb]:outline-solid",
  "[&::-webkit-slider-runnable-track]:bg-transparent [&::-moz-range-track]:bg-transparent",
);

/**
 * Price filter drawn as a dimension line: end ticks at the cheapest and dearest product, a blueprint
 * span between the two handles, the chosen figures above. Two native range inputs, so keyboard,
 * touch and screen readers work as they do everywhere ("Minimum price, $190").
 */
export function PriceRange({ bounds, minPrice, maxPrice, onCommit }: PriceRangeProps) {
  const { floor, ceil } = priceScale(bounds);
  const [low, setLow] = useState(() => clamp(minPrice ?? floor, floor, ceil));
  const [high, setHigh] = useState(() => clamp(maxPrice ?? ceil, floor, ceil));
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const schedule = (nextLow: Money, nextHigh: Money) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onCommit({ minPrice: nextLow > floor ? nextLow : undefined, maxPrice: nextHigh < ceil ? nextHigh : undefined });
    }, COMMIT_DELAY_MS);
  };

  const handleLow = (event: ChangeEvent<HTMLInputElement>) => {
    const next = Math.min(Number(event.currentTarget.value), high);
    setLow(next);
    schedule(next, high);
  };
  const handleHigh = (event: ChangeEvent<HTMLInputElement>) => {
    const next = Math.max(Number(event.currentTarget.value), low);
    setHigh(next);
    schedule(low, next);
  };

  const span = Math.max(ceil - floor, 1);
  const lowPercent = ((low - floor) / span) * PERCENT;
  const highPercent = ((high - floor) / span) * PERCENT;
  // When both handles meet at the top end, the low one must stay on top or it could never move back.
  const isLowOnTop = lowPercent > PERCENT / 2;

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Price</legend>
      <p className="type-figure flex items-baseline justify-between text-title-sm font-light text-fg" aria-hidden="true">
        <span>{formatMoney(low)}</span>
        <span className="mx-3 h-px flex-1 self-center bg-line" />
        <span>{formatMoney(high)}</span>
      </p>
      <div className="relative mt-3 h-11">
        <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
        <span aria-hidden="true" className="absolute top-1/2 left-0 h-3 w-px -translate-y-1/2 bg-fg-muted" />
        <span aria-hidden="true" className="absolute top-1/2 right-0 h-3 w-px -translate-y-1/2 bg-fg-muted" />
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-px bg-accent-line"
          style={{ left: `${lowPercent}%`, right: `${PERCENT - highPercent}%` }}
        />
        <input
          type="range"
          aria-label="Minimum price"
          aria-valuetext={formatMoney(low)}
          min={floor}
          max={ceil}
          step={PRICE_STEP_CENTS}
          value={low}
          onChange={handleLow}
          className={cn(RANGE_CLASSES, isLowOnTop ? "z-2" : "z-1")}
        />
        <input
          type="range"
          aria-label="Maximum price"
          aria-valuetext={formatMoney(high)}
          min={floor}
          max={ceil}
          step={PRICE_STEP_CENTS}
          value={high}
          onChange={handleHigh}
          className={cn(RANGE_CLASSES, isLowOnTop ? "z-1" : "z-2")}
        />
      </div>
      <p aria-hidden="true" className="type-label flex justify-between text-fg-muted">
        <span>{formatMoney(floor)}</span>
        <span>{formatMoney(ceil)}</span>
      </p>
    </fieldset>
  );
}
