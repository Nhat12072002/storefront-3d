/**
 * Wording of the dashboard's figures: the change of a figure against the previous period, the days
 * of the period and the times of orders. Pure and pinned to UTC like every admin date, so the server
 * and the browser print the same text.
 */
import { STORE } from "@/config/store";

import type { StatDelta } from "../kit/stat-tile";

/** The typographic minus, so "−3%" lines up with "+3%". */
const MINUS = "−";

/** Changes under this many percent keep one decimal ("+2.5%"); larger ones print whole ("+38%"). */
const WHOLE_PERCENT_FROM = 10;

const PERCENT = new Intl.NumberFormat(STORE.locale, { maximumFractionDigits: 0 });
const PERCENT_ONE_DECIMAL = new Intl.NumberFormat(STORE.locale, { maximumFractionDigits: 1 });

const DAY = new Intl.DateTimeFormat(STORE.locale, { month: "short", day: "numeric", timeZone: "UTC" });
const DAY_WITH_YEAR = new Intl.DateTimeFormat(STORE.locale, {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const WEEKDAY = new Intl.DateTimeFormat(STORE.locale, {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const TIME_OF_DAY = new Intl.DateTimeFormat(STORE.locale, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

export interface PeriodDeltaOptions {
  /** What the change is measured against: "vs previous 30 days". */
  label: string;
  /** Prints the change as an amount when the previous period had none to divide by. */
  formatAmount: (value: number) => string;
}

function formatPercent(change: number): string {
  const size = Math.abs(change);
  const format = size < WHOLE_PERCENT_FROM ? PERCENT_ONE_DECIMAL : PERCENT;
  const printed = format.format(size);
  // A change too small to print still shows that there was one.
  if (printed === "0") return "<0.1%";
  return `${change > 0 ? "+" : MINUS}${printed}%`;
}

/**
 * The change of a figure against the previous period, as a StatTile prints it: a percentage, or the
 * amount itself when the previous period had nothing ("+$1,240"). Every figure on the dashboard is
 * good news when it grows, so up is positive.
 */
export function periodDelta(current: number, previous: number, { label, formatAmount }: PeriodDeltaOptions): StatDelta {
  if (current === previous) return { value: "0%", direction: "flat", tone: "neutral", label };
  const direction = current > previous ? "up" : "down";
  const tone = direction === "up" ? "positive" : "negative";
  if (previous === 0) return { value: `+${formatAmount(current)}`, direction, tone, label };
  return { value: formatPercent(((current - previous) / previous) * 100), direction, tone, label };
}

function dayDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

/** "Dec 3" for the UTC day "2026-12-03". */
export function formatDay(day: string): string {
  return DAY.format(dayDate(day));
}

/** "Thu, Dec 3". */
export function formatWeekday(day: string): string {
  return WEEKDAY.format(dayDate(day));
}

/** "Dec 3, 2026". */
export function formatDayWithYear(day: string): string {
  return DAY_WITH_YEAR.format(dayDate(day));
}

/** "18:40 UTC" for an ISO moment: the time under a date from formatOrderDate. */
export function formatTimeOfDay(iso: string): string {
  return `${TIME_OF_DAY.format(new Date(iso))} UTC`;
}

/** "Nov 11 – Dec 10, 2026", or with both years when the period spans New Year. */
export function formatDayRange(first: string, last: string): string {
  const isSameYear = first.slice(0, 4) === last.slice(0, 4);
  return `${isSameYear ? formatDay(first) : formatDayWithYear(first)} – ${formatDayWithYear(last)}`;
}
