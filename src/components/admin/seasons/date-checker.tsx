"use client";

import { useState, type ReactNode } from "react";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  CHINA_UTC_OFFSET,
  daysBetween,
  isoDate,
  lunarNewYear,
  midAutumn,
  parseIsoDate,
  resolveSeason,
  SEASON_IDS,
  SEASON_INFO,
  windowContaining,
  type CalendarDate,
  type SeasonSettings,
} from "@/domain/seasons";

import { formatLongDay, formatRange } from "./season-format";

/** The years the lunar calendar is computed for, less a year at each end for windows that cross. */
const FIRST_DATE = "1901-01-01";
const LAST_DATE = "2198-12-31";

function sameDay(a: CalendarDate, b: CalendarDate): boolean {
  return daysBetween(a, b) === 0;
}

export interface DateCheckerProps {
  settings: SeasonSettings;
  today: CalendarDate;
  idPrefix: string;
}

/**
 * Any day, past or future, and what the store would show on it with these settings, with the
 * year's lunar holidays as Vietnam keeps them (and the day China keeps, in the years they differ).
 */
export function DateChecker({ settings, today, idPrefix }: DateCheckerProps) {
  const [value, setValue] = useState(() => isoDate(today));
  const parsed = parseIsoDate(value);
  const date = parsed && value >= FIRST_DATE && value <= LAST_DATE ? parsed : null;

  let answer: ReactNode = "Choose a day between 1901 and 2198.";
  let holidays: ReactNode = null;
  if (date) {
    const active = resolveSeason(settings, date);
    const alsoIn = SEASON_IDS.filter(
      (id) => id !== active?.id && settings.seasons[id].mode === "auto" && windowContaining(id, settings.seasons[id], date) !== null,
    );
    answer = active ? (
      <>
        <span className="font-medium text-fg">{SEASON_INFO[active.id].name}</span> shows
        {active.source === "forced" ? ", switched on by hand" : active.window ? `, in its window ${formatRange(active.window.start, active.window.end)}` : ""}.
        {alsoIn.length > 0 ? (
          <span className="block text-fg-muted">
            {alsoIn.map((id) => SEASON_INFO[id].name).join(" and ")} {alsoIn.length === 1 ? "is" : "are"} in a window too;{" "}
            {SEASON_INFO[active.id].name} comes first.
          </span>
        ) : null}
      </>
    ) : (
      "No season shows."
    );
    const tet = lunarNewYear(date.year);
    const tetChina = lunarNewYear(date.year, CHINA_UTC_OFFSET);
    const moon = midAutumn(date.year);
    const moonChina = midAutumn(date.year, CHINA_UTC_OFFSET);
    holidays = (
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-small">
        <dt className="text-fg-muted">Tết {date.year}</dt>
        <dd className="text-fg">
          {formatLongDay(tet)}
          {sameDay(tet, tetChina) ? null : <span className="block text-caption text-fg-muted">China: {formatLongDay(tetChina)}</span>}
        </dd>
        <dt className="text-fg-muted">Trung Thu {date.year}</dt>
        <dd className="text-fg">
          {formatLongDay(moon)}
          {sameDay(moon, moonChina) ? null : <span className="block text-caption text-fg-muted">China: {formatLongDay(moonChina)}</span>}
        </dd>
      </dl>
    );
  }

  return (
    <section aria-labelledby={`${idPrefix}-check`} className="flex min-w-0 flex-col gap-4">
      <h2 id={`${idPrefix}-check`} className="type-label text-fg-muted">
        Check a date
      </h2>
      <Field label="Day" hint="Vietnam's calendar (UTC+7), which the lunar holidays are worked out for.">
        <Input type="date" value={value} min={FIRST_DATE} max={LAST_DATE} onChange={(event) => setValue(event.target.value)} className="font-mono" />
      </Field>
      <div role="status" className="flex flex-col gap-3 border-l border-accent-line pl-4 text-small text-fg-muted">
        <p>{answer}</p>
        {holidays}
      </div>
    </section>
  );
}
