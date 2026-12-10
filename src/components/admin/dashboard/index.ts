/**
 * The admin dashboard (/admin): the period select, the sales figures and their daily chart, the best
 * sellers, the work waiting and the recent orders. Each data part is an async Server Component that
 * checks the admin and streams under its own <Suspense> with the skeleton exported beside it:
 *
 *   <Suspense fallback={<SalesFiguresSkeleton />}>
 *     <SalesFigures searchParams={searchParams} />
 *   </Suspense>
 *
 * PeriodSelect and RevenueChart are Client Components; the period helpers are pure and client-safe.
 */
export { BestSellers, BestSellersSkeleton } from "./best-sellers";
export { DailyRevenue, DailyRevenueSkeleton } from "./daily-revenue";
export { DashboardSection, type DashboardSectionProps } from "./dashboard-section";
export {
  comparisonLabel,
  DASHBOARD_PERIOD_PARAM,
  DASHBOARD_PERIODS,
  dashboardHref,
  DEFAULT_DASHBOARD_PERIOD,
  parseDashboardPeriod,
  periodLabel,
  type DashboardPeriod,
} from "./period";
export { PeriodSelect, PeriodSelectFallback, type PeriodSelectProps } from "./period-select";
export { RecentOrders, RecentOrdersSkeleton } from "./recent-orders";
export { SalesFigures, SalesFiguresSkeleton } from "./sales-figures";
export { WorkWaiting, WorkWaitingSkeleton } from "./work-waiting";
