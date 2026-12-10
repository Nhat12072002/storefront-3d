import { describe, expect, it } from "vitest";

import {
  addDays,
  currentOrNextWindow,
  daysBetween,
  DEFAULT_SEASONS,
  isoDate,
  parseIsoDate,
  resolveSeason,
  sameSeasonSettings,
  SEASON_IDS,
  seasonAnchor,
  storeDate,
  upcomingWindows,
  windowContaining,
  type CalendarDate,
  type Season,
  type SeasonId,
  type SeasonSettings,
} from "@/domain/seasons";

function date(value: string): CalendarDate {
  const parsed = parseIsoDate(value);
  if (!parsed) throw new Error(`Bad date ${value}`);
  return parsed;
}

function settingsWith(changes: Partial<Record<SeasonId, Partial<Season>>>): SeasonSettings {
  const settings = structuredClone(DEFAULT_SEASONS);
  for (const id of SEASON_IDS) settings.seasons[id] = { ...settings.seasons[id], ...changes[id] };
  return settings;
}

/** Only `id` runs on its schedule; every other season is off. */
function only(id: SeasonId, change: Partial<Season> = {}): SeasonSettings {
  const changes = Object.fromEntries(SEASON_IDS.map((other) => [other, { mode: "off" as const }]));
  return settingsWith({ ...changes, [id]: { mode: "auto", ...change } });
}

function showing(settings: SeasonSettings, day: string): SeasonId | null {
  return resolveSeason(settings, date(day))?.id ?? null;
}

describe("anchors", () => {
  it("puts Black Friday on the day after the fourth Thursday of November", () => {
    const fridays = [2024, 2025, 2026, 2027, 2028, 2029, 2030].map((year) => isoDate(seasonAnchor("black-friday", year)));
    expect(fridays).toEqual(["2024-11-29", "2025-11-28", "2026-11-27", "2027-11-26", "2028-11-24", "2029-11-23", "2030-11-29"]);
  });

  it("follows the lunar calendar for Tết and Trung Thu", () => {
    expect(isoDate(seasonAnchor("tet", 2027))).toBe("2027-02-06");
    expect(isoDate(seasonAnchor("mid-autumn", 2027))).toBe("2027-09-15");
  });

  it("keeps the fixed holidays on their dates", () => {
    expect(isoDate(seasonAnchor("christmas", 2026))).toBe("2026-12-25");
    expect(isoDate(seasonAnchor("new-year", 2027))).toBe("2027-01-01");
    expect(isoDate(seasonAnchor("valentine", 2027))).toBe("2027-02-14");
    expect(isoDate(seasonAnchor("halloween", 2026))).toBe("2026-10-31");
  });
});

describe("windows", () => {
  it("runs from leadDays before to lagDays after the holiday, both days included", () => {
    const christmas = DEFAULT_SEASONS.seasons.christmas;
    const window = windowContaining("christmas", christmas, date("2026-12-11"));
    expect(window && [isoDate(window.start), isoDate(window.anchor), isoDate(window.end)]).toEqual(["2026-12-01", "2026-12-25", "2026-12-26"]);
    expect(windowContaining("christmas", christmas, date("2026-11-30"))).toBeNull();
    expect(windowContaining("christmas", christmas, date("2026-12-27"))).toBeNull();
  });

  it("crosses into the next year from the holiday's side", () => {
    const newYear = DEFAULT_SEASONS.seasons["new-year"];
    const fromDecember = windowContaining("new-year", newYear, date("2026-12-31"));
    expect(fromDecember && isoDate(fromDecember.anchor)).toBe("2027-01-01");
    const fromJanuary = windowContaining("new-year", newYear, date("2027-01-02"));
    expect(fromJanuary && isoDate(fromJanuary.anchor)).toBe("2027-01-01");
    expect(windowContaining("new-year", newYear, date("2027-01-03"))).toBeNull();
  });

  it("starts Tết on the right side of the year boundary", () => {
    // Tết 2028 is 26 January: with 30 days of lead the window opens in December 2027.
    const tet = { ...DEFAULT_SEASONS.seasons.tet, leadDays: 30 };
    const window = windowContaining("tet", tet, date("2027-12-28"));
    expect(window && isoDate(window.anchor)).toBe("2028-01-26");
  });
});

describe("which season shows", () => {
  it("shows Christmas on 11 December with the shipped settings", () => {
    const active = resolveSeason(DEFAULT_SEASONS, date("2026-12-11"));
    expect(active).toMatchObject({ id: "christmas", source: "scheduled" });
  });

  it("walks the shipped year", () => {
    expect(showing(DEFAULT_SEASONS, "2026-12-31")).toBe("new-year");
    expect(showing(DEFAULT_SEASONS, "2027-01-15")).toBeNull();
    expect(showing(DEFAULT_SEASONS, "2027-01-27")).toBe("tet");
    // Tết (6 February 2027, until the 12th) comes before Valentine's in precedence.
    expect(showing(DEFAULT_SEASONS, "2027-02-10")).toBe("tet");
    expect(showing(DEFAULT_SEASONS, "2027-02-13")).toBe("valentine");
    expect(showing(DEFAULT_SEASONS, "2027-02-15")).toBeNull();
    expect(showing(DEFAULT_SEASONS, "2027-09-10")).toBe("mid-autumn");
    expect(showing(DEFAULT_SEASONS, "2027-10-28")).toBe("halloween");
    // Black Friday ships switched off.
    expect(showing(DEFAULT_SEASONS, "2027-11-26")).toBeNull();
  });

  it("lets an earlier season in the order win an overlap", () => {
    const settings = settingsWith({ "black-friday": { mode: "auto" }, christmas: { leadDays: 45 } });
    expect(showing(settings, "2026-11-28")).toBe("black-friday");
    expect(showing(settings, "2026-12-01")).toBe("christmas");
  });

  it("puts a season forced on above every schedule, whatever the date", () => {
    const settings = settingsWith({ halloween: { mode: "on" } });
    const active = resolveSeason(settings, date("2026-12-11"));
    expect(active).toMatchObject({ id: "halloween", source: "forced", window: null });
  });

  it("never shows a season switched off, even in its window", () => {
    expect(showing(settingsWith({ christmas: { mode: "off" } }), "2026-12-24")).toBeNull();
    expect(showing(only("valentine"), "2027-02-14")).toBe("valentine");
    expect(showing(only("valentine", { leadDays: 0 }), "2027-02-13")).toBeNull();
  });
});

describe("store dates", () => {
  it("reads the calendar date in Vietnam, UTC+7", () => {
    expect(isoDate(storeDate(new Date("2026-12-10T16:59:59Z")))).toBe("2026-12-10");
    expect(isoDate(storeDate(new Date("2026-12-10T17:00:00Z")))).toBe("2026-12-11");
    expect(isoDate(storeDate(new Date("2026-12-10T17:00:00Z"), "Europe/Copenhagen"))).toBe("2026-12-10");
  });

  it("parses only real ISO dates", () => {
    expect(parseIsoDate("2028-02-29")).toEqual({ year: 2028, month: 2, day: 29 });
    expect(parseIsoDate("2027-02-29")).toBeNull();
    expect(parseIsoDate("2026-13-01")).toBeNull();
    expect(parseIsoDate("11/12/2026")).toBeNull();
  });

  it("counts days across months and years", () => {
    expect(isoDate(addDays(date("2026-12-31"), 1))).toBe("2027-01-01");
    expect(isoDate(addDays(date("2028-03-01"), -1))).toBe("2028-02-29");
    expect(daysBetween(date("2026-12-11"), date("2027-02-06"))).toBe(57);
    expect(daysBetween(date("2027-02-06"), date("2026-12-11"))).toBe(-57);
  });
});

describe("the year at a glance", () => {
  it("lists the windows ahead, soonest first, without the seasons switched off", () => {
    const windows = upcomingWindows(DEFAULT_SEASONS, date("2026-12-11"));
    expect(windows.map((window) => `${window.id} ${isoDate(window.start)}`)).toEqual([
      "christmas 2026-12-01",
      "new-year 2026-12-31",
      "tet 2027-01-27",
      "valentine 2027-02-08",
      "mid-autumn 2027-09-05",
      "halloween 2027-10-25",
      "christmas 2027-12-01",
    ]);
  });
});

describe("a season's own window", () => {
  it("is the one it is in, or the next to start", () => {
    const tet = DEFAULT_SEASONS.seasons.tet;
    const inside = currentOrNextWindow("tet", tet, date("2027-02-10"));
    expect([isoDate(inside.start), isoDate(inside.anchor), isoDate(inside.end)]).toEqual(["2027-01-27", "2027-02-06", "2027-02-12"]);
    const ahead = currentOrNextWindow("tet", tet, date("2026-12-11"));
    expect(isoDate(ahead.anchor)).toBe("2027-02-06");
    const after = currentOrNextWindow("tet", tet, date("2027-02-13"));
    expect(isoDate(after.anchor)).toBe("2028-01-26");
    const christmas = currentOrNextWindow("christmas", DEFAULT_SEASONS.seasons.christmas, date("2026-12-27"));
    expect(isoDate(christmas.start)).toBe("2027-12-01");
  });
});

describe("comparing settings", () => {
  it("ignores the order keys were written in", () => {
    const copy = structuredClone(DEFAULT_SEASONS);
    const { ribbon, ...rest } = copy.seasons.tet;
    copy.seasons.tet = { ribbon, ...rest };
    expect(sameSeasonSettings(copy, DEFAULT_SEASONS)).toBe(true);
    copy.seasons.tet.ribbon = { ...ribbon, text: "Changed" };
    expect(sameSeasonSettings(copy, DEFAULT_SEASONS)).toBe(false);
  });
});
