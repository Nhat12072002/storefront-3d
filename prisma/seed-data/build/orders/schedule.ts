/**
 * When generated orders were placed: a year of history that grows toward today, with a holiday peak,
 * a summer dip, busier weekends and evening shopping hours.
 */
import { MINUTES_PER_HOUR, daysBefore, minutesAfter } from "../../support/clock";
import type { Rng } from "../../support/random";

export const HISTORY_DAYS = 365;

/**
 * The newest generated order is at least this many days old. The last two days belong to the open
 * orders of ./recipes.ts, which are placed by hand so every open state has examples.
 */
export const BACKGROUND_NEWEST_DAYS_AGO = 2;

/** Orders a day a year ago, relative to today's rate. */
const GROWTH_START = 0.55;

const MONTH = { january: 0, july: 6, august: 7, november: 10, december: 11 } as const;
const HOLIDAY_START_DAY = 20;
const HOLIDAY_END_DAY = 23;
const POST_HOLIDAY_END_DAY = 10;
const SEASON_FACTOR = { holidayNovember: 1.8, holidayDecember: 1.6, postHoliday: 0.8, summer: 0.85 } as const;
const WEEKEND_FACTOR = 1.15;
const SUNDAY = 0;
const SATURDAY = 6;

/** Relative orders per UTC hour, midnight first: quiet nights, a lunchtime bump and a long evening. */
const HOURLY_WEIGHTS = [2, 1, 1, 1, 1, 2, 3, 4, 5, 5, 6, 6, 7, 6, 6, 6, 7, 8, 9, 10, 10, 8, 5, 3] as const;
const HOURS = HOURLY_WEIGHTS.map((_, hour) => hour);

function seasonFactor(date: Date): number {
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  if (month === MONTH.november && day >= HOLIDAY_START_DAY) return SEASON_FACTOR.holidayNovember;
  if (month === MONTH.december && day <= HOLIDAY_END_DAY) return SEASON_FACTOR.holidayDecember;
  if (month === MONTH.january && day <= POST_HOLIDAY_END_DAY) return SEASON_FACTOR.postHoliday;
  if (month === MONTH.july || month === MONTH.august) return SEASON_FACTOR.summer;
  return 1;
}

function weekdayFactor(date: Date): number {
  const weekday = date.getUTCDay();
  return weekday === SATURDAY || weekday === SUNDAY ? WEEKEND_FACTOR : 1;
}

/** Start of the UTC day `daysAgo` days before `now` (which is itself midnight UTC). */
function startOfDayAgo(now: Date, daysAgo: number): Date {
  return daysBefore(now, daysAgo + 1);
}

function dayWeight(now: Date, daysAgo: number): number {
  const date = startOfDayAgo(now, daysAgo);
  const growth = GROWTH_START + (1 - GROWTH_START) * (1 - daysAgo / HISTORY_DAYS);
  return growth * seasonFactor(date) * weekdayFactor(date);
}

/** `count` order times between a year ago and BACKGROUND_NEWEST_DAYS_AGO, oldest first. */
export function scheduleOrderTimes(now: Date, count: number, rng: Rng): Date[] {
  const days = Array.from({ length: HISTORY_DAYS - BACKGROUND_NEWEST_DAYS_AGO }, (_, i) => i + BACKGROUND_NEWEST_DAYS_AGO);
  const weights = new Map(days.map((daysAgo) => [daysAgo, dayWeight(now, daysAgo)]));
  const times = Array.from({ length: count }, () => {
    const daysAgo = rng.weighted(days, (day) => weights.get(day) ?? 0);
    const hour = rng.weighted(HOURS, (candidate) => HOURLY_WEIGHTS[candidate]);
    const minuteOfDay = hour * MINUTES_PER_HOUR + rng.int(0, MINUTES_PER_HOUR - 1);
    return minutesAfter(startOfDayAgo(now, daysAgo), minuteOfDay);
  });
  return times.sort((a, b) => a.getTime() - b.getTime());
}
