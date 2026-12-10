import { describe, expect, it } from "vitest";

import {
  addDays,
  CHINA_UTC_OFFSET,
  fromJulianDayNumber,
  isoDate,
  julianDayNumber,
  lunarNewYear,
  lunarToSolar,
  midAutumn,
  solarToLunar,
  VIETNAM_UTC_OFFSET,
} from "@/domain/seasons";

/** Tết Nguyên Đán as Vietnam keeps it (UTC+7). */
const TET_VIETNAM: Record<number, string> = {
  2020: "2020-01-25",
  2021: "2021-02-12",
  2022: "2022-02-01",
  2023: "2023-01-22",
  2024: "2024-02-10",
  2025: "2025-01-29",
  2026: "2026-02-17",
  2027: "2027-02-06",
  2028: "2028-01-26",
  2029: "2029-02-13",
  // The new moon falls at about 16:07 UTC on 2 February: 23:07 in Hà Nội, 00:07 the next day in
  // Beijing. Vietnam starts the year a day before China (see below).
  2030: "2030-02-02",
  2031: "2031-01-23",
  2032: "2032-02-11",
  2033: "2033-01-31",
  2034: "2034-02-19",
  2035: "2035-02-08",
};

/** Tết Trung Thu, the 15th day of the 8th lunar month, in Vietnam. */
const MID_AUTUMN_VIETNAM: Record<number, string> = {
  2020: "2020-10-01",
  2021: "2021-09-21",
  2022: "2022-09-10",
  2023: "2023-09-29",
  2024: "2024-09-17",
  2025: "2025-10-06",
  2026: "2026-09-25",
  2027: "2027-09-15",
  2028: "2028-10-03",
  2029: "2029-09-22",
  2030: "2030-09-12",
};

/**
 * Years when a new moon close to midnight puts the start of a month on different days in Vietnam
 * (UTC+7) and China (UTC+8). 1985 is the famous one: the month-11 and leap-month rules then move
 * Vietnam's Tết a whole month earlier.
 */
const TET_DIFFERS = [
  { year: 1985, vietnam: "1985-01-21", china: "1985-02-20" },
  { year: 2007, vietnam: "2007-02-17", china: "2007-02-18" },
  { year: 2030, vietnam: "2030-02-02", china: "2030-02-03" },
];

describe("julian day numbers", () => {
  it("matches the reference epoch and round-trips", () => {
    expect(julianDayNumber({ year: 2000, month: 1, day: 1 })).toBe(2451545);
    expect(julianDayNumber({ year: 1900, month: 1, day: 1 })).toBe(2415021);
    for (let day = 2415021; day < 2415021 + 365 * 300; day += 97) {
      expect(julianDayNumber(fromJulianDayNumber(day))).toBe(day);
    }
  });
});

describe("Tết Nguyên Đán", () => {
  it.each(Object.entries(TET_VIETNAM))("falls on the published date in %s", (year, date) => {
    expect(isoDate(lunarNewYear(Number(year)))).toBe(date);
  });

  it("is lunar 1/1 and never before 21 January or after 20 February", () => {
    for (let year = 1950; year <= 2100; year += 1) {
      const tet = lunarNewYear(year);
      expect(solarToLunar(tet)).toEqual({ year, month: 1, day: 1, isLeap: false });
      const day = tet.month === 1 ? tet.day : 31 + tet.day;
      expect(day).toBeGreaterThanOrEqual(21);
      expect(day).toBeLessThanOrEqual(51);
    }
  });

  it.each(TET_DIFFERS)("differs between Vietnam and China in $year", ({ year, vietnam, china }) => {
    expect(isoDate(lunarNewYear(year, VIETNAM_UTC_OFFSET))).toBe(vietnam);
    expect(isoDate(lunarNewYear(year, CHINA_UTC_OFFSET))).toBe(china);
  });

  it("moves with the time zone in exactly these years of 1901–2100", () => {
    const differs: number[] = [];
    for (let year = 1901; year <= 2100; year += 1) {
      if (isoDate(lunarNewYear(year, VIETNAM_UTC_OFFSET)) !== isoDate(lunarNewYear(year, CHINA_UTC_OFFSET))) differs.push(year);
    }
    expect(differs).toEqual([1903, 1916, 1935, 1965, 1968, 1969, 1985, 2007, 2030, 2053]);
  });
});

describe("Tết Trung Thu", () => {
  it.each(Object.entries(MID_AUTUMN_VIETNAM))("falls on the published date in %s", (year, date) => {
    expect(isoDate(midAutumn(Number(year)))).toBe(date);
  });

  it("is a day later in China in 2034", () => {
    expect(isoDate(midAutumn(2034, VIETNAM_UTC_OFFSET))).toBe("2034-09-26");
    expect(isoDate(midAutumn(2034, CHINA_UTC_OFFSET))).toBe("2034-09-27");
  });

  it("is the full moon of lunar month 8, between 7 September and 8 October", () => {
    for (let year = 1950; year <= 2100; year += 1) {
      const day = midAutumn(year);
      expect(solarToLunar(day)).toEqual({ year, month: 8, day: 15, isLeap: false });
      const dayOfAutumn = day.month === 9 ? day.day : 30 + day.day;
      expect(dayOfAutumn).toBeGreaterThanOrEqual(7);
      expect(dayOfAutumn).toBeLessThanOrEqual(38);
    }
  });
});

describe("solar and lunar dates", () => {
  it("round-trips every day of 2023–2026, leap month included", () => {
    let date = { year: 2023, month: 1, day: 1 };
    let sawLeap = false;
    while (date.year < 2027) {
      const lunar = solarToLunar(date);
      sawLeap ||= lunar.isLeap;
      expect(lunarToSolar(lunar)).toEqual(date);
      date = addDays(date, 1);
    }
    expect(sawLeap).toBe(true);
  });

  it("finds the leap second month of 2023", () => {
    expect(solarToLunar({ year: 2023, month: 3, day: 22 })).toEqual({ year: 2023, month: 2, day: 1, isLeap: true });
    expect(isoDate(lunarToSolar({ year: 2023, month: 2, day: 1, isLeap: true })!)).toBe("2023-03-22");
  });

  it("refuses dates the calendar does not have", () => {
    // 2024 has no leap month.
    expect(lunarToSolar({ year: 2024, month: 5, day: 1, isLeap: true })).toBeNull();
    // The 12th month of lunar 2025 has 29 days (Tết 2026 is the next day).
    expect(lunarToSolar({ year: 2025, month: 12, day: 30, isLeap: false })).toBeNull();
    expect(isoDate(lunarToSolar({ year: 2025, month: 12, day: 29, isLeap: false })!)).toBe("2026-02-16");
  });

  it("gives months of 29 or 30 days", () => {
    let date = lunarNewYear(2026);
    for (let month = 0; month < 13; month += 1) {
      const next = addDays(date, 29);
      const length = solarToLunar(next).day === 1 ? 29 : 30;
      expect([29, 30]).toContain(length);
      date = addDays(date, length);
      expect(solarToLunar(date).day).toBe(1);
    }
  });
});

/** The ICU "chinese" calendar in `Intl`: the first day of lunar month 1 in `year`, read in Beijing. */
function intlChineseNewYear(year: number): string | null {
  const format = new Intl.DateTimeFormat("en-u-ca-chinese", { timeZone: "Asia/Shanghai", month: "numeric", day: "numeric" });
  for (let day = Date.UTC(year, 0, 15, 4); day <= Date.UTC(year, 1, 25, 4); day += 86_400_000) {
    const parts = format.formatToParts(new Date(day));
    if (parts.find((part) => part.type === "month")?.value === "1" && parts.find((part) => part.type === "day")?.value === "1") {
      return new Date(day).toISOString().slice(0, 10);
    }
  }
  return null;
}

describe("cross-check against Intl's Chinese calendar", () => {
  it("agrees with ICU for China (UTC+8) in nearly every year, and by a day at most", () => {
    // ICU computes the moon with a shorter series and misses a few new moons that fall minutes from
    // midnight in Beijing (2027 and 2030 among them, where the published dates side with the
    // astronomical method). It differs between ICU versions, so the test allows a few such years.
    const years = Array.from({ length: 61 }, (_, index) => 1990 + index);
    const misses = years.filter((year) => intlChineseNewYear(year) !== isoDate(lunarNewYear(year, CHINA_UTC_OFFSET)));
    expect(misses.length).toBeLessThanOrEqual(4);
    for (const year of misses) {
      const intl = intlChineseNewYear(year);
      expect(intl).not.toBeNull();
      const ours = lunarNewYear(year, CHINA_UTC_OFFSET);
      const apart = Math.abs(julianDayNumber(ours) - julianDayNumber({ year, month: Number(intl!.slice(5, 7)), day: Number(intl!.slice(8, 10)) }));
      expect(apart).toBe(1);
    }
  });
});
