import { EmptyState, Panel } from "@/components/admin/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { STORE } from "@/config/store";
import { formatMoney } from "@/lib/money";
import { getDailyRevenue, type DailyRevenuePoint } from "@/server/admin";

import type { RawSearchParams } from "../kit/list-query";
import { formatDay, formatDayRange, formatDayWithYear, formatWeekday } from "./format";
import { parseDashboardPeriod, periodLabel } from "./period";
import { RevenueChart, type RevenueChartPoint } from "./revenue-chart";

const PANEL_ID = "overview-daily-revenue";
const SUMMARY_ID = "overview-daily-revenue-summary";
const PANEL_TITLE = "Daily revenue";
/** The gridlines drawn while the chart loads, the baseline last. */
const SKELETON_GRIDLINES = ["top", "upper", "lower", "base"] as const;

/** The last day is still running, and "today" would mislead anyone whose own day is not the UTC one. */
function toChartPoints(points: readonly DailyRevenuePoint[]): RevenueChartPoint[] {
  const lastIndex = points.length - 1;
  return points.map((point, index) => ({
    ...point,
    label: formatDay(point.day),
    longLabel: index === lastIndex ? `${formatWeekday(point.day)}, so far` : formatWeekday(point.day),
  }));
}

/** The sentence that names the chart image: the total, the best day and the days without sales. */
function summarize(points: readonly DailyRevenuePoint[], range: string): string {
  const total = points.reduce((sum, point) => sum + point.revenue, 0);
  const best = points.reduce((leader, point) => (point.revenue > leader.revenue ? point : leader));
  const quietDays = points.filter((point) => point.revenue === 0).length;
  const quiet =
    quietDays === 0
      ? "Sales on every day."
      : `No sales on ${quietDays} of ${points.length} ${points.length === 1 ? "day" : "days"}.`;
  return `${formatMoney(total)} in revenue from ${range}. Best day: ${formatWeekday(best.day)}, with ${formatMoney(best.revenue)}. ${quiet}`;
}

export interface DailyRevenueProps {
  searchParams: Promise<RawSearchParams>;
  /** The panel's number on the overview, by what shows. */
  index: number;
}

/**
 * The period's revenue day by day, in a numbered panel with the dates it covers. Needs
 * reports.view, which the read checks. Reads the session, the URL and the orders, so it streams in
 * under its own <Suspense>.
 */
export async function DailyRevenue({ searchParams, index }: DailyRevenueProps) {
  const period = parseDashboardPeriod(await searchParams);
  const { points } = await getDailyRevenue(period);
  const range = formatDayRange(points[0].day, points[points.length - 1].day);
  const hasSales = points.some((point) => point.revenue > 0);
  // Phones drop the dates beside the title to keep it on one line; the summary repeats them.
  const rangeLabel = <p className="mr-2 type-label text-fg-muted max-sm:hidden">{range}</p>;

  return (
    <Panel id={PANEL_ID} index={index} title={PANEL_TITLE} actions={rangeLabel}>
      {hasSales ? (
        <div className="flex flex-col gap-4">
          <RevenueChart points={toChartPoints(points)} currency={STORE.currency} summaryId={SUMMARY_ID} />
          <p id={SUMMARY_ID} className="border-t border-line pt-3 text-small text-fg-muted">
            {summarize(points, range)}
          </p>
          {/* The clip sits on a wrapper: a table ignores the 1px box of sr-only and would stretch the page. */}
          <div className="sr-only">
            <table>
              <caption>
                {PANEL_TITLE}, {range}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Revenue</th>
                  <th scope="col">Orders</th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.day}>
                    <th scope="row">{formatDayWithYear(point.day)}</th>
                    <td>{formatMoney(point.revenue)}</td>
                    <td>{point.orders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState
          label="No sales yet"
          title={`Nothing was sold in the ${periodLabel(period).toLowerCase()}.`}
          description="Paid orders show here day by day, from the day they are paid. Cancelled and refunded orders never count."
        />
      )}
    </Panel>
  );
}

/** The panel, the axis and its gridlines while the days stream in. */
export function DailyRevenueSkeleton({ index }: Pick<DailyRevenueProps, "index">) {
  return (
    <Panel index={index} title={PANEL_TITLE}>
      <div role="status" className="flex flex-col gap-4">
        <VisuallyHidden>Loading the daily revenue</VisuallyHidden>
        <div aria-hidden="true" className="grid grid-cols-[3.75rem_minmax(0,1fr)] pb-8">
          <div className="flex h-58 flex-col justify-between pt-5 pr-3">
            {SKELETON_GRIDLINES.map((line) => (
              <Skeleton key={line} className="ml-auto h-2.5 w-9" />
            ))}
          </div>
          <div className="flex h-58 flex-col justify-between pt-6">
            {SKELETON_GRIDLINES.map((line) => (
              <span key={line} className={line === "base" ? "h-px bg-line-strong" : "h-px bg-line"} />
            ))}
          </div>
        </div>
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
    </Panel>
  );
}
