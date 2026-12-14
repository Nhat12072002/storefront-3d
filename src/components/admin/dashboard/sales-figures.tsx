import { formatCount, StatGrid, StatGridSkeleton, StatTile } from "@/components/admin/kit";
import { formatMoney } from "@/lib/money";
import { getDashboardSales } from "@/server/admin";

import type { RawSearchParams } from "../kit/list-query";
import { periodDelta } from "./format";
import { comparisonLabel, parseDashboardPeriod, periodLabel } from "./period";

export interface SalesFiguresProps {
  searchParams: Promise<RawSearchParams>;
}

/**
 * The period's four key figures, each with its change against the previous period of the same
 * length. Needs reports.view: the overview renders it only for roles that hold it, and the read
 * checks again. Reads the session, the URL and the orders, so it streams in under its own <Suspense>.
 */
export async function SalesFigures({ searchParams }: SalesFiguresProps) {
  const period = parseDashboardPeriod(await searchParams);
  const { current, previous } = await getDashboardSales(period);
  const label = comparisonLabel(period);
  const money = { label, formatAmount: (cents: number) => formatMoney(cents) };
  const count = { label, formatAmount: formatCount };
  // An average needs orders on both sides before it can change.
  const averageDelta =
    current.averageOrderValue !== null && previous.averageOrderValue !== null
      ? periodDelta(current.averageOrderValue, previous.averageOrderValue, money)
      : undefined;

  return (
    <StatGrid label={`Sales, ${periodLabel(period).toLowerCase()}`}>
      <StatTile
        label="Revenue"
        value={formatMoney(current.revenue)}
        delta={periodDelta(current.revenue, previous.revenue, money)}
        note="Paid orders, tax and shipping in, refunds out."
      />
      <StatTile
        label="Orders"
        value={formatCount(current.orders)}
        delta={periodDelta(current.orders, previous.orders, count)}
        note="Paid in the period, not cancelled or refunded."
      />
      <StatTile
        label="Average order"
        value={current.averageOrderValue === null ? "—" : formatMoney(current.averageOrderValue)}
        delta={averageDelta}
        note={current.averageOrderValue === null ? "No paid orders in the period." : "Revenue per paid order."}
      />
      <StatTile
        label="New customers"
        value={formatCount(current.newCustomers)}
        delta={periodDelta(current.newCustomers, previous.newCustomers, count)}
        note="Customer accounts opened."
      />
    </StatGrid>
  );
}

/** The four tiles while the figures stream in. */
export function SalesFiguresSkeleton() {
  return <StatGridSkeleton tiles={4} />;
}
