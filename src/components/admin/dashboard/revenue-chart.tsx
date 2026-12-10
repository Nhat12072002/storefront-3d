"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

import { STORE } from "@/config/store";
import { formatMoney } from "@/lib/money";
import { clamp, cn } from "@/lib/utils";

import {
  columnHeight,
  columnLayout,
  columnPath,
  LABEL_HALF_WIDTH,
  labelledDays,
  readoutPlacement,
  valueTicks,
} from "./chart-scale";

/** One day of the chart, its labels worded on the server so both renders print the same text. */
export interface RevenueChartPoint {
  /** The UTC day: "2026-12-03". */
  day: string;
  /** Cents. */
  revenue: number;
  orders: number;
  /** Under the axis: "Dec 3". */
  label: string;
  /** In the readout: "Thu, Dec 3", "Thu, Dec 10, so far". */
  longLabel: string;
}

export interface RevenueChartProps {
  points: readonly RevenueChartPoint[];
  currency: string;
  /** Id of the text that names the chart image: its summary, printed with it. */
  summaryId: string;
  className?: string;
}

/** Height of the drawing, the room above the top gridline (for the best day's label) included. */
const PLOT_HEIGHT = 232;
const HEADROOM = 24;
/** The baseline's hairline sits inside the drawing. */
const BASELINE = PLOT_HEIGHT - 0.5;
const PLOT_SPAN = BASELINE - HEADROOM;
/** Arrow keys step a day; Page Up and Page Down a week. */
const WEEK = 7;
/** Ticks from this many cents print short ("$15K"), one style for the whole axis. */
const COMPACT_TICKS_FROM = 1_000_000;

function ordersPhrase(orders: number): string {
  if (orders === 0) return "No orders";
  return orders === 1 ? "1 order" : `${orders} orders`;
}

function tickFormatter(top: number, currency: string): (cents: number) => string {
  if (top < COMPACT_TICKS_FROM) return (cents) => formatMoney(cents, { currency });
  const compact = new Intl.NumberFormat(STORE.locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  });
  return (cents) => compact.format(cents / 100);
}

/** The y of a value, on the pixel grid so hairlines stay crisp. */
function valueY(value: number, top: number): number {
  return Math.round(BASELINE - (value / top) * PLOT_SPAN) + 0.5;
}

type EdgeAlign = "start" | "center" | "end";

const ALIGN_CLASSES: Record<EdgeAlign, string> = {
  start: "",
  center: "-translate-x-1/2 text-center",
  end: "-translate-x-full text-right",
};

interface DayPosition {
  /** The day's centre, as a share of the drawing's width: true before and after it is measured. */
  percent: number;
  /** The day's centre in pixels, on the measured width. */
  center: number;
}

/**
 * Where a label over or under a day starts: centred on the day, or flush with its column's outer
 * edge when centring would push it past the edge of the drawing.
 */
function labelPlacement(position: DayPosition, width: number, column: number, halfWidth: number) {
  const align: EdgeAlign =
    position.center < halfWidth ? "start" : position.center > width - halfWidth ? "end" : "center";
  const offset = align === "start" ? -column / 2 : align === "end" ? column / 2 : 0;
  return { align, left: `calc(${position.percent}% + ${offset}px)` };
}

/**
 * Daily revenue as columns on the drawing-sheet grid: hairline gridlines and baseline, mono figures,
 * one blueprint column per day (thin, rounded at the top, square on the baseline) and the best day
 * labelled with its amount. The drawing is an image named by the summary printed with it; a pointer,
 * a touch or the arrow keys (the frame is a slider over the days) read any day out. The page also
 * lists the days in a table for screen readers.
 *
 * Columns need the drawing's width in pixels (they stay thin and keep their gaps at any width), so
 * they are drawn once the frame is measured, growing from the baseline; the grid is there before.
 */
export function RevenueChart({ points, currency, summaryId, className }: RevenueChartProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    // The observer reports once on observe(), which takes the first measurement.
    const observer = new ResizeObserver(([entry]) => {
      const measured = Math.round(entry.contentRect.width);
      if (measured > 0) setWidth(measured);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const count = points.length;
  const ticks = valueTicks(Math.max(0, ...points.map((point) => point.revenue)));
  const top = ticks[ticks.length - 1];
  const formatTick = tickFormatter(top, currency);
  const { slot, column } = columnLayout(width ?? 0, count);
  const positionOf = (index: number): DayPosition => ({
    percent: ((index + 0.5) / count) * 100,
    center: (index + 0.5) * slot,
  });

  let peakIndex = -1;
  points.forEach((point, index) => {
    if (point.revenue > 0 && (peakIndex < 0 || point.revenue > points[peakIndex].revenue)) peakIndex = index;
  });

  // A day picked in a longer period stays in range when a shorter one streams in under it.
  const activeIndex = pickedIndex === null ? null : Math.min(pickedIndex, count - 1);
  const sliderIndex = activeIndex ?? count - 1;
  const sliderPoint = points[sliderIndex];
  const active = activeIndex === null ? null : points[activeIndex];

  const indexAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return clamp(Math.floor(((event.clientX - box.left) / box.width) * count), 0, count - 1);
  };
  const handlePointer = (event: PointerEvent<HTMLDivElement>) => setPickedIndex(indexAt(event));

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowLeft: sliderIndex - 1,
      ArrowDown: sliderIndex - 1,
      ArrowRight: sliderIndex + 1,
      ArrowUp: sliderIndex + 1,
      PageDown: sliderIndex - WEEK,
      PageUp: sliderIndex + WEEK,
      Home: 0,
      End: count - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPickedIndex(clamp(next, 0, count - 1));
  };

  // The readout sits beside the active column where there is room, and always inside the drawing.
  const readout =
    activeIndex !== null && width !== null ? readoutPlacement(positionOf(activeIndex).center, column, width) : null;
  let readoutStyle: CSSProperties | undefined;
  if (readout) {
    readoutStyle =
      readout.side === "left" ? { right: readout.inset, top: HEADROOM } : { left: readout.inset, top: HEADROOM };
  }

  return (
    <div className={cn("grid grid-cols-[3.75rem_minmax(0,1fr)]", className)}>
      {/* The value axis: one figure per gridline, set against the drawing. */}
      <div aria-hidden="true" className="relative" style={{ height: PLOT_HEIGHT }}>
        {ticks.map((tick) => (
          <span
            key={tick}
            className="absolute right-3 -translate-y-1/2 type-figure text-label leading-none whitespace-nowrap text-fg-muted"
            style={{ top: valueY(tick, top) }}
          >
            {formatTick(tick)}
          </span>
        ))}
      </div>

      <div className="min-w-0">
        <div ref={frameRef} className="relative" style={{ height: PLOT_HEIGHT }}>
          <svg role="img" aria-labelledby={summaryId} width="100%" height={PLOT_HEIGHT} className="block overflow-visible">
            {activeIndex !== null && width !== null ? (
              <rect x={activeIndex * slot} y={HEADROOM} width={slot} height={PLOT_SPAN} className="fill-fg/6" />
            ) : null}
            {ticks.map((tick) => (
              <line
                key={tick}
                x1="0"
                x2="100%"
                y1={valueY(tick, top)}
                y2={valueY(tick, top)}
                shapeRendering="crispEdges"
                className={tick === 0 ? "stroke-line-strong" : "stroke-line"}
              />
            ))}
            {width !== null ? (
              <g key={count}>
                {points.map((point, index) => {
                  const height = columnHeight(point.revenue, top, PLOT_SPAN);
                  if (height === 0) return null;
                  return (
                    <path
                      key={point.day}
                      d={columnPath(Math.round(positionOf(index).center - column / 2), BASELINE - 0.5, column, height)}
                      style={{ animationDelay: `${Math.round((index / count) * 360)}ms` }}
                      className={cn(
                        "origin-bottom animate-[draw-y_900ms_var(--ease-draw)_both] transition-colors duration-fast [transform-box:fill-box]",
                        index === activeIndex ? "fill-accent" : "fill-accent-line",
                      )}
                    />
                  );
                })}
              </g>
            ) : null}
          </svg>

          {width !== null && peakIndex >= 0 && activeIndex === null ? (
            <PeakLabel
              text={formatMoney(points[peakIndex].revenue, { currency })}
              placement={labelPlacement(positionOf(peakIndex), width, column, LABEL_HALF_WIDTH * 1.5)}
              top={BASELINE - columnHeight(points[peakIndex].revenue, top, PLOT_SPAN) - 6}
            />
          ) : null}

          {active && readout ? (
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute z-raised flex w-max max-w-40 flex-col gap-0.5 rounded-xs border border-line-strong ground-surface px-3 py-2",
                readout.side === "left" && "items-end text-right",
              )}
              style={readoutStyle}
            >
              <span className="type-figure text-small font-medium text-fg">{formatMoney(active.revenue, { currency })}</span>
              <span className="text-caption text-fg-muted">{ordersPhrase(active.orders)}</span>
              <span className="mt-1 type-label text-fg-muted">{active.longLabel}</span>
            </div>
          ) : null}

          <div
            role="slider"
            tabIndex={0}
            aria-label="Day"
            aria-orientation="horizontal"
            aria-valuemin={1}
            aria-valuemax={count}
            aria-valuenow={sliderIndex + 1}
            aria-valuetext={`${sliderPoint.longLabel}: ${formatMoney(sliderPoint.revenue, { currency })}, ${ordersPhrase(sliderPoint.orders).toLowerCase()}`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse" && document.activeElement !== event.currentTarget) setPickedIndex(null);
            }}
            onFocus={() => setPickedIndex((current) => current ?? count - 1)}
            onBlur={() => setPickedIndex(null)}
            onKeyDown={handleKeyDown}
            className="absolute inset-0 cursor-crosshair touch-pan-y rounded-xs focus-visible:outline-offset-4"
          />
        </div>

        {/* The day axis: a clean step of days, today always among them. */}
        <div aria-hidden="true" className="relative h-8">
          {width !== null
            ? labelledDays(count, width).map((index) => {
                const { align, left } = labelPlacement(positionOf(index), width, column, LABEL_HALF_WIDTH);
                return (
                  <span
                    key={points[index].day}
                    className={cn(
                      "absolute top-2.5 type-figure text-label leading-none whitespace-nowrap transition-colors duration-fast",
                      index === activeIndex ? "text-fg" : "text-fg-muted",
                      ALIGN_CLASSES[align],
                    )}
                    style={{ left }}
                  >
                    {points[index].label}
                  </span>
                );
              })
            : null}
        </div>
      </div>
    </div>
  );
}

interface PeakLabelProps {
  text: string;
  placement: { align: EdgeAlign; left: string };
  top: number;
}

/** The best day's amount, on the cap of its column. */
function PeakLabel({ text, placement, top }: PeakLabelProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute -translate-y-full type-figure text-label leading-none whitespace-nowrap text-fg",
        ALIGN_CLASSES[placement.align],
      )}
      style={{ left: placement.left, top }}
    >
      {text}
    </span>
  );
}
