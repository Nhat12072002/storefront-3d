/**
 * The admin dashboard (/admin): the period select, the sales figures and their daily chart, the best
 * sellers, the work waiting, the recent orders and the reader's own access. The page renders one
 * request-time part, DashboardBody, which reads the session once and lays out the panels the role may
 * see (panels.ts), numbered by what shows; each data part then streams under its own <Suspense> with
 * the skeleton exported beside it:
 *
 *   <Suspense fallback={<OverviewSkeleton />}>
 *     <DashboardBody searchParams={searchParams} />
 *   </Suspense>
 *
 * PeriodSelect and RevenueChart are Client Components; the period and panel helpers are pure and
 * client-safe.
 */
export { BestSellers, BestSellersSkeleton, type BestSellersProps } from "./best-sellers";
export { DailyRevenue, DailyRevenueSkeleton, type DailyRevenueProps } from "./daily-revenue";
export { DashboardBody, OverviewSkeleton, type DashboardBodyProps } from "./dashboard-body";
export { DashboardSection, type DashboardSectionProps } from "./dashboard-section";
export {
  planDashboard,
  visibleWorkLines,
  WORK_WAITING_ACCESS,
  WORK_WAITING_LINES,
  type DashboardPanelKey,
  type DashboardPanelPlan,
  type DashboardPlan,
  type WorkWaitingLine,
} from "./panels";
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
export { RecentOrders, RecentOrdersSkeleton, type RecentOrdersProps } from "./recent-orders";
export { SalesFigures, SalesFiguresSkeleton } from "./sales-figures";
export {
  WorkWaiting,
  WorkWaitingSkeleton,
  type WorkWaitingProps,
  type WorkWaitingSkeletonProps,
} from "./work-waiting";
