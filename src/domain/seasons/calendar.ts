/**
 * When each season is on. A season follows a holiday (its anchor): it starts `leadDays` before and
 * ends `lagDays` after, both days included, counted on the calendar of the store's time zone. The
 * lunar holidays come from lunar.ts, Black Friday from the weekday rule, the rest are fixed dates.
 *
 * Which season shows: a season forced on beats every automatic one; among equals, the order of
 * SEASON_IDS decides (Black Friday, then Tết, …). Only one season shows at a time.
 */
import { fromJulianDayNumber, julianDayNumber, lunarNewYear, midAutumn, type CalendarDate } from "./lunar";
import { SEASON_IDS, type Season, type SeasonId, type SeasonSettings } from "./schema";

/** The store's calendar for the seasons: Vietnam, where the lunar holidays are computed for. */
export const SEASON_TIME_ZONE = "Asia/Ho_Chi_Minh";

const NOVEMBER = 11;
const THURSDAY = 4;

/** The Friday after the fourth Thursday of November. */
function blackFriday(year: number): CalendarDate {
  const firstOfNovember = julianDayNumber({ year, month: NOVEMBER, day: 1 });
  // Julian day numbers count Monday as 0 modulo 7.
  const weekday = (firstOfNovember + 1) % 7;
  const firstThursday = firstOfNovember + ((THURSDAY - weekday + 7) % 7);
  return fromJulianDayNumber(firstThursday + 21 + 1);
}

/** The holiday a season is measured from, in Gregorian `year`. */
export function seasonAnchor(id: SeasonId, year: number): CalendarDate {
  switch (id) {
    case "tet":
      return lunarNewYear(year);
    case "mid-autumn":
      return midAutumn(year);
    case "christmas":
      return { year, month: 12, day: 25 };
    case "new-year":
      return { year, month: 1, day: 1 };
    case "valentine":
      return { year, month: 2, day: 14 };
    case "halloween":
      return { year, month: 10, day: 31 };
    case "black-friday":
      return blackFriday(year);
  }
}

export interface SeasonWindow {
  id: SeasonId;
  anchor: CalendarDate;
  start: CalendarDate;
  end: CalendarDate;
}

function windowFor(id: SeasonId, season: Season, year: number): SeasonWindow {
  const anchor = seasonAnchor(id, year);
  const day = julianDayNumber(anchor);
  return {
    id,
    anchor,
    start: fromJulianDayNumber(day - season.leadDays),
    end: fromJulianDayNumber(day + season.lagDays),
  };
}

/** The window of `id` around `date`, if `date` falls in one (windows may cross into another year). */
export function windowContaining(id: SeasonId, season: Season, date: CalendarDate): SeasonWindow | null {
  const day = julianDayNumber(date);
  for (const year of [date.year - 1, date.year, date.year + 1]) {
    const window = windowFor(id, season, year);
    if (julianDayNumber(window.start) <= day && day <= julianDayNumber(window.end)) return window;
  }
  return null;
}

/** The window of `id` that holds `date` or, when none does, the next one to start after it. */
export function currentOrNextWindow(id: SeasonId, season: Season, date: CalendarDate): SeasonWindow {
  const current = windowContaining(id, season, date);
  if (current) return current;
  const day = julianDayNumber(date);
  for (const year of [date.year, date.year + 1]) {
    const window = windowFor(id, season, year);
    if (julianDayNumber(window.start) > day) return window;
  }
  return windowFor(id, season, date.year + 2);
}

export type SeasonSource = "forced" | "scheduled";

export interface ActiveSeason {
  id: SeasonId;
  season: Season;
  source: SeasonSource;
  /** The window it is in; null when forced on. */
  window: SeasonWindow | null;
}

/** The season the store shows on `date`, or null. */
export function resolveSeason(settings: SeasonSettings, date: CalendarDate): ActiveSeason | null {
  for (const id of SEASON_IDS) {
    const season = settings.seasons[id];
    if (season.mode === "on") return { id, season, source: "forced", window: windowContaining(id, season, date) };
  }
  for (const id of SEASON_IDS) {
    const season = settings.seasons[id];
    if (season.mode !== "auto") continue;
    const window = windowContaining(id, season, date);
    if (window) return { id, season, source: "scheduled", window };
  }
  return null;
}

const DATE_PARTS = new Intl.DateTimeFormat("en-CA", { timeZone: SEASON_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** The calendar date of `instant` in the store's time zone. */
export function storeDate(instant: Date, timeZone: string = SEASON_TIME_ZONE): CalendarDate {
  const format = timeZone === SEASON_TIME_ZONE ? DATE_PARTS : new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const parts = Object.fromEntries(format.formatToParts(instant).map((part) => [part.type, part.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

/** "2026-12-11". */
export function isoDate({ year, month, day }: CalendarDate): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** "2026-12-11" → the date, or null. */
export function parseIsoDate(value: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  const roundTrip = fromJulianDayNumber(julianDayNumber(date));
  return roundTrip.year === date.year && roundTrip.month === date.month && roundTrip.day === date.day ? date : null;
}

export function addDays(date: CalendarDate, days: number): CalendarDate {
  return fromJulianDayNumber(julianDayNumber(date) + days);
}

/** Days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: CalendarDate, to: CalendarDate): number {
  return julianDayNumber(to) - julianDayNumber(from);
}

/**
 * Every window that ends on or after `from` and starts within `days` of it, soonest first: the
 * admin's year at a glance. Seasons switched off are left out; a season forced on has no window.
 */
export function upcomingWindows(settings: SeasonSettings, from: CalendarDate, days = 366): SeasonWindow[] {
  const first = julianDayNumber(from);
  const last = first + days;
  const windows: SeasonWindow[] = [];
  for (const id of SEASON_IDS) {
    const season = settings.seasons[id];
    if (season.mode !== "auto") continue;
    for (const year of [from.year - 1, from.year, from.year + 1, from.year + 2]) {
      const window = windowFor(id, season, year);
      if (julianDayNumber(window.end) >= first && julianDayNumber(window.start) <= last) windows.push(window);
    }
  }
  return windows.sort((a, b) => julianDayNumber(a.start) - julianDayNumber(b.start));
}
