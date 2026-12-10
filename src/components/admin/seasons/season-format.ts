import type { CalendarDate } from "@/domain/seasons";

/*
 * Dates of the seasons editor. They are calendar days in the store's time zone already, so they are
 * written as UTC to keep the formatter from moving them.
 */

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const WEEKDAY_DAY_YEAR = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

function utc({ year, month, day }: CalendarDate): Date {
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year);
  return date;
}

/** "6 Feb", or "6 Feb 2027" with the year. */
export function formatDay(date: CalendarDate, withYear = false): string {
  return (withYear ? DAY_YEAR : DAY).format(utc(date));
}

/** "Saturday, 6 February 2027". */
export function formatLongDay(date: CalendarDate): string {
  return WEEKDAY_DAY_YEAR.format(utc(date));
}

/** No break inside a date: a range wraps only after its dash. */
function unbroken(text: string): string {
  return text.replace(/ /g, "\u00a0");
}

/** "27 Jan – 12 Feb 2027", or "28 Dec 2026 – 2 Jan 2027" across a new year. */
export function formatRange(start: CalendarDate, end: CalendarDate): string {
  const from = unbroken(formatDay(start, start.year !== end.year));
  return `${from}\u00a0– ${unbroken(formatDay(end, true))}`;
}

/** "Jan". */
export function formatMonth(year: number, month: number): string {
  return MONTH.format(utc({ year, month, day: 1 }));
}
