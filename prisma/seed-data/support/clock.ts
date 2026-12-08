/**
 * Date arithmetic for the seed. Every seeded date is an offset from the moment of seeding
 * (`now`), so the history always ends "today" whenever the seed runs.
 */
export const MINUTES_PER_HOUR = 60;
export const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;

export function minutesBefore(date: Date, minutes: number): Date {
  return new Date(date.getTime() - minutes * MS_PER_MINUTE);
}

export function minutesAfter(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MS_PER_MINUTE);
}

export function daysBefore(date: Date, days: number): Date {
  return new Date(date.getTime() - days * MS_PER_DAY);
}

export function daysAfter(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

/** Whole and fractional minutes from `earlier` to `later` (negative when the order is reversed). */
export function minutesBetween(earlier: Date, later: Date): number {
  return (later.getTime() - earlier.getTime()) / MS_PER_MINUTE;
}

/** The later of two dates. */
export function latest(first: Date, second: Date): Date {
  return first.getTime() >= second.getTime() ? first : second;
}

/** The earlier of two dates. */
export function earliest(first: Date, second: Date): Date {
  return first.getTime() <= second.getTime() ? first : second;
}

/**
 * Midnight UTC at the start of the day that contains `date`. The seed measures every date from this
 * point rather than from the exact second it runs, so two runs on the same day write identical rows.
 */
export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
