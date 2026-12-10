/**
 * The Vietnamese lunisolar calendar (âm lịch), computed: Tết is the first day of the first lunar
 * month and Trung Thu the fifteenth of the eighth, and both move every year.
 *
 * The method is the one Hồ Ngọc Đức published for the Vietnamese calendar, built on the new-moon
 * and solar-longitude series of Jean Meeus ("Astronomical Algorithms"): a lunar month starts on the
 * civil day of a new moon, month 11 holds the winter solstice, and in a year of 13 months the first
 * month without a major solar term is the leap month. Every step depends on where midnight falls,
 * so the result depends on the time zone. Vietnam keeps UTC+7 and China UTC+8: when a new moon
 * falls between 16:00 and 17:00 UTC the two countries start the month on different days. From 1901
 * to 2100 that moves Tết in ten years, among them 1985 (a whole month: 21 January in Vietnam, 20
 * February in China, through the leap-month rule), 2007 and 2030 (2 February against 3 February).
 * The ICU "chinese" calendar in `Intl` cannot stand in for this: it is China's calendar, and its
 * shorter lunar series misses new moons that fall minutes from midnight (Tết 2027 and 2030 among
 * them). tests/unit/seasons-lunar.test.ts holds the published dates and the cross-check.
 *
 * Valid for 1900–2199 (the range the series is fitted for). Pure: no Date objects, no time zone
 * database; dates are { year, month, day } on the Gregorian calendar.
 */

export interface CalendarDate {
  year: number;
  /** 1–12. */
  month: number;
  day: number;
}

export interface LunarDate {
  year: number;
  /** 1–12; with `isLeap`, the repeated month after it. */
  month: number;
  day: number;
  isLeap: boolean;
}

/** Hours east of UTC. */
export const VIETNAM_UTC_OFFSET = 7;
export const CHINA_UTC_OFFSET = 8;

const DEGREE = Math.PI / 180;
/** Mean length of a synodic month, days. */
const SYNODIC_MONTH = 29.530588853;
/** Julian day of the new moon of 1900-01-01, the series' month 0. */
const EPOCH_NEW_MOON = 2415021.076998695;
const EPOCH_DAY = 2415021;

/** Julian day number of a Gregorian (or, before 1582-10-15, Julian) calendar date. */
export function julianDayNumber({ year, month, day }: CalendarDate): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const gregorian = day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  if (gregorian >= 2299161) return gregorian;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
}

/** The calendar date of a Julian day number. */
export function fromJulianDayNumber(jdn: number): CalendarDate {
  let b = 0;
  let c: number;
  if (jdn > 2299160) {
    const a = jdn + 32044;
    b = Math.floor((4 * a + 3) / 146097);
    c = a - Math.floor((b * 146097) / 4);
  } else {
    c = jdn + 32082;
  }
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    day: e - Math.floor((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * Math.floor(m / 10),
    year: b * 100 + d - 4800 + Math.floor(m / 10),
  };
}

/** Julian day (UT, fractional) of the k-th new moon after the one of 1900-01-01. */
function newMoon(k: number): number {
  const t = k / 1236.85;
  const t2 = t * t;
  const t3 = t2 * t;
  let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3;
  jd += 0.00033 * Math.sin((166.56 + 132.87 * t - 0.009173 * t2) * DEGREE);
  const sunAnomaly = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3;
  const moonAnomaly = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3;
  const latitude = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3;
  const sin = (degrees: number) => Math.sin(degrees * DEGREE);
  let correction = (0.1734 - 0.000393 * t) * sin(sunAnomaly) + 0.0021 * sin(2 * sunAnomaly);
  correction += -0.4068 * sin(moonAnomaly) + 0.0161 * sin(2 * moonAnomaly) - 0.0004 * sin(3 * moonAnomaly);
  correction += 0.0104 * sin(2 * latitude) - 0.0051 * sin(sunAnomaly + moonAnomaly);
  correction += -0.0074 * sin(sunAnomaly - moonAnomaly) + 0.0004 * sin(2 * latitude + sunAnomaly);
  correction += -0.0004 * sin(2 * latitude - sunAnomaly) - 0.0006 * sin(2 * latitude + moonAnomaly);
  correction += 0.001 * sin(2 * latitude - moonAnomaly) + 0.0005 * sin(2 * moonAnomaly + sunAnomaly);
  // ΔT, the difference between terrestrial and universal time, in days.
  const deltaT =
    t < -11
      ? 0.001 + 0.000839 * t + 0.0002261 * t2 - 0.00000845 * t3 - 0.000000081 * t * t3
      : -0.000278 + 0.000265 * t + 0.000262 * t2;
  return jd + correction - deltaT;
}

/** Apparent longitude of the sun, radians in [0, 2π), at Julian day `jd` (UT). */
function sunLongitude(jd: number): number {
  const t = (jd - 2451545.0) / 36525;
  const t2 = t * t;
  const anomaly = 357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2;
  const meanLongitude = 280.46645 + 36000.76983 * t + 0.0003032 * t2;
  let center = (1.9146 - 0.004817 * t - 0.000014 * t2) * Math.sin(DEGREE * anomaly);
  center += (0.019993 - 0.000101 * t) * Math.sin(DEGREE * 2 * anomaly) + 0.00029 * Math.sin(DEGREE * 3 * anomaly);
  const longitude = (meanLongitude + center) * DEGREE;
  return longitude - Math.PI * 2 * Math.floor(longitude / (Math.PI * 2));
}

/** The civil day (Julian day number, local) of the k-th new moon. */
function newMoonDay(k: number, offset: number): number {
  return Math.floor(newMoon(k) + 0.5 + offset / 24);
}

/** Which twelfth of the ecliptic (0–11) the sun is in at the start of local day `jdn`. */
function sunSector(jdn: number, offset: number): number {
  return Math.floor((sunLongitude(jdn - 0.5 - offset / 24) / Math.PI) * 6);
}

/** First day of lunar month 11 (the month of the winter solstice) of Gregorian `year`. */
function lunarMonth11(year: number, offset: number): number {
  const days = julianDayNumber({ year, month: 12, day: 31 }) - EPOCH_DAY;
  const k = Math.floor(days / SYNODIC_MONTH);
  const start = newMoonDay(k, offset);
  return sunSector(start, offset) >= 9 ? newMoonDay(k - 1, offset) : start;
}

/** In a 13-month year starting at month 11 (`month11`): how many months after it the leap month falls. */
function leapMonthOffset(month11: number, offset: number): number {
  const k = Math.floor((month11 - EPOCH_NEW_MOON) / SYNODIC_MONTH + 0.5);
  let index = 1;
  let sector = sunSector(newMoonDay(k + index, offset), offset);
  let last: number;
  do {
    last = sector;
    index += 1;
    sector = sunSector(newMoonDay(k + index, offset), offset);
  } while (sector !== last && index < 14);
  return index - 1;
}

/** The lunar date of a Gregorian date, for a calendar kept at `offset` hours east of UTC. */
export function solarToLunar(date: CalendarDate, offset: number = VIETNAM_UTC_OFFSET): LunarDate {
  const dayNumber = julianDayNumber(date);
  const k = Math.floor((dayNumber - EPOCH_NEW_MOON) / SYNODIC_MONTH);
  let monthStart = newMoonDay(k + 1, offset);
  if (monthStart > dayNumber) monthStart = newMoonDay(k, offset);
  let a11 = lunarMonth11(date.year, offset);
  let b11 = a11;
  let year: number;
  if (a11 >= monthStart) {
    year = date.year;
    a11 = lunarMonth11(date.year - 1, offset);
  } else {
    year = date.year + 1;
    b11 = lunarMonth11(date.year + 1, offset);
  }
  const day = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let isLeap = false;
  let month = diff + 11;
  if (b11 - a11 > 365) {
    const leap = leapMonthOffset(a11, offset);
    if (diff >= leap) {
      month = diff + 10;
      if (diff === leap) isLeap = true;
    }
  }
  if (month > 12) month -= 12;
  if (month >= 11 && diff < 4) year -= 1;
  return { year, month, day, isLeap };
}

/**
 * The Gregorian date of a lunar date, or null when it does not exist (a leap month the year does
 * not have, or day 30 of a 29-day month).
 */
export function lunarToSolar(lunar: LunarDate, offset: number = VIETNAM_UTC_OFFSET): CalendarDate | null {
  const { year, month, day, isLeap } = lunar;
  const a11 = month < 11 ? lunarMonth11(year - 1, offset) : lunarMonth11(year, offset);
  const b11 = month < 11 ? lunarMonth11(year, offset) : lunarMonth11(year + 1, offset);
  const k = Math.floor(0.5 + (a11 - EPOCH_NEW_MOON) / SYNODIC_MONTH);
  let monthOffset = month - 11;
  if (monthOffset < 0) monthOffset += 12;
  if (b11 - a11 > 365) {
    const leap = leapMonthOffset(a11, offset);
    let leapMonth = leap - 2;
    if (leapMonth < 0) leapMonth += 12;
    if (isLeap && month !== leapMonth) return null;
    if (isLeap || monthOffset >= leap) monthOffset += 1;
  } else if (isLeap) {
    return null;
  }
  const monthStart = newMoonDay(k + monthOffset, offset);
  const solar = fromJulianDayNumber(monthStart + day - 1);
  // A 29-day month has no day 30: the date would be the first of the next month.
  if (day > 29 && solarToLunar(solar, offset).day !== day) return null;
  return solar;
}

/** Tết Nguyên Đán: 1st day of the 1st lunar month of `year`. */
export function lunarNewYear(year: number, offset: number = VIETNAM_UTC_OFFSET): CalendarDate {
  const date = lunarToSolar({ year, month: 1, day: 1, isLeap: false }, offset);
  if (!date) throw new Error(`No lunar new year for ${year}`);
  return date;
}

/** Tết Trung Thu, the Mid-Autumn Festival: 15th day of the 8th lunar month of `year`. */
export function midAutumn(year: number, offset: number = VIETNAM_UTC_OFFSET): CalendarDate {
  const date = lunarToSolar({ year, month: 8, day: 15, isLeap: false }, offset);
  if (!date) throw new Error(`No mid-autumn day for ${year}`);
  return date;
}
