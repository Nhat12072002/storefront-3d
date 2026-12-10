import {
  addDays,
  daysBetween,
  SEASON_IDS,
  SEASON_INFO,
  upcomingWindows,
  type CalendarDate,
  type SeasonId,
  type SeasonSettings,
  type SeasonWindow,
} from "@/domain/seasons";
import { cn } from "@/lib/utils";

import { formatMonth, formatRange } from "./season-format";

/** The span the timeline draws, in days from today. */
const SPAN_DAYS = 365;

/** Name column and track, from sm; stacked on phones. */
const ROW_GRID = "grid grid-cols-1 gap-x-4 sm:grid-cols-[9rem_minmax(0,1fr)]";

function percent(days: number): string {
  return `${((Math.min(Math.max(days, 0), SPAN_DAYS) / SPAN_DAYS) * 100).toFixed(3)}%`;
}

interface MonthTick {
  key: string;
  /** Three letters: "Sep", where en-GB writes "Sept". */
  label: string;
  offset: number;
  /** Days of the month within the span. */
  days: number;
}

/** A month shorter than this within the span (the last, cut off) goes unnamed. */
const NAMED_MONTH_DAYS = 20;

/** The first day of every month after today and within the span. */
function monthTicks(today: CalendarDate): MonthTick[] {
  const ticks: MonthTick[] = [];
  for (let step = 1; step <= 12; step++) {
    const month = ((today.month - 1 + step) % 12) + 1;
    const year = today.year + Math.floor((today.month - 1 + step) / 12);
    const offset = daysBetween(today, { year, month, day: 1 });
    if (offset < SPAN_DAYS) ticks.push({ key: `${year}-${month}`, label: formatMonth(year, month).slice(0, 3), offset, days: 0 });
  }
  ticks.forEach((tick, index) => {
    tick.days = (ticks[index + 1]?.offset ?? SPAN_DAYS) - tick.offset;
  });
  return ticks;
}

/** The month rules and today's line behind a row's bars. */
function Rules({ ticks }: { ticks: readonly MonthTick[] }) {
  return (
    <>
      <span className="absolute inset-y-0 left-0 w-px bg-accent-line" />
      {ticks.map((tick) => (
        <span key={tick.key} className="absolute inset-y-0 w-px bg-line" style={{ left: percent(tick.offset) }} />
      ))}
    </>
  );
}

export interface SeasonTimelineProps {
  settings: SeasonSettings;
  today: CalendarDate;
  /** Id prefix for the heading: pages left behind stay in the document. */
  idPrefix: string;
}

/**
 * The year ahead at a glance: one row per season, its windows as bars from today, the holiday
 * itself as a tick. A season forced on fills its row; one switched off says so. Where two windows
 * overlap, the row higher up shows (the order of precedence). Every row also gives its dates in
 * words, so the drawing is never the only way to read it.
 */
export function SeasonTimeline({ settings, today, idPrefix }: SeasonTimelineProps) {
  const windows = upcomingWindows(settings, today, SPAN_DAYS);
  const byId = new Map<SeasonId, SeasonWindow[]>();
  for (const window of windows) byId.set(window.id, [...(byId.get(window.id) ?? []), window]);
  const ticks = monthTicks(today);

  return (
    <section aria-labelledby={`${idPrefix}-timeline`} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${idPrefix}-timeline`} className="type-label text-fg-muted">
          The year ahead
        </h2>
        <p className="type-label type-figure text-fg-muted">{formatRange(today, addDays(today, SPAN_DAYS - 1))}</p>
      </div>
      <div aria-hidden="true" className={ROW_GRID}>
        <span className="type-label text-accent max-sm:hidden">Today</span>
        <div className="relative h-4">
          {ticks.map((tick) => (
            <span
              key={tick.key}
              className={cn("absolute top-0 -translate-x-1/2 type-label text-fg-muted", tick.days < NAMED_MONTH_DAYS && "hidden")}
              style={{ left: percent(tick.offset + tick.days / 2) }}
            >
              <span className="sm:hidden">{tick.label.slice(0, 1)}</span>
              <span className="max-sm:hidden">{tick.label}</span>
            </span>
          ))}
        </div>
      </div>
      <ol className="flex flex-col border-b border-line">
        {SEASON_IDS.map((id) => {
          const season = settings.seasons[id];
          const rows = byId.get(id) ?? [];
          // One window a line: Christmas can come twice in a year from today.
          const summary =
            season.mode === "on"
              ? ["Always on"]
              : season.mode === "off"
                ? ["Off"]
                : rows.length > 0
                  ? rows.map((window) => formatRange(window.start, window.end))
                  : ["Not in the next year"];
          return (
            <li key={id} className={cn(ROW_GRID, "gap-y-1.5 border-t border-line py-2.5")}>
              <p className="flex min-w-0 flex-col">
                <span className={cn("truncate text-small font-medium", season.mode === "off" ? "text-fg-muted" : "text-fg")}>
                  {SEASON_INFO[id].name}
                </span>
                {summary.map((line) => (
                  <span key={line} className="text-caption text-fg-muted">
                    {line}
                  </span>
                ))}
              </p>
              <div aria-hidden="true" className="relative h-6 self-center">
                <Rules ticks={ticks} />
                {season.mode === "on" ? (
                  <span className="absolute inset-y-1.5 right-0 left-0 rounded-xs border border-accent-line bg-[repeating-linear-gradient(135deg,var(--color-accent-line)_0_1px,transparent_1px_6px)]" />
                ) : null}
                {season.mode === "auto"
                  ? rows.map((window) => {
                      const from = daysBetween(today, window.start);
                      const to = daysBetween(today, window.end) + 1;
                      const anchor = daysBetween(today, window.anchor);
                      return (
                        <span key={`${window.start.year}-${window.start.month}-${window.start.day}`}>
                          <span
                            className="absolute inset-y-1.5 min-w-1 rounded-xs border border-accent-line bg-accent-line/20"
                            style={{ left: percent(from), width: `calc(${percent(to)} - ${percent(from)})` }}
                          />
                          {anchor >= 0 && anchor < SPAN_DAYS ? (
                            <span className="absolute inset-y-0 w-px bg-fg" style={{ left: percent(anchor + 0.5) }} />
                          ) : null}
                        </span>
                      );
                    })
                  : null}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-caption text-fg-muted">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-5 rounded-xs border border-accent-line bg-accent-line/20" />
          Its window
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-px bg-fg" />
          The holiday
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-px bg-accent-line" />
          Today
        </span>
        <span>Where windows overlap, the season higher up shows.</span>
      </p>
    </section>
  );
}
