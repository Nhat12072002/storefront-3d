import { Suspense, type ReactNode } from "react";

import { YourAccessPanel, YourAccessPanelSkeleton } from "@/components/admin/access/your-access-panel";
import { EmptyState } from "@/components/admin/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { can } from "@/domain/access/can";
import { requireStaff } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { StaffAccess } from "@/types/access";

import type { RawSearchParams } from "../kit/list-query";
import { BestSellers, BestSellersSkeleton } from "./best-sellers";
import { DailyRevenue, DailyRevenueSkeleton } from "./daily-revenue";
import { DashboardSection } from "./dashboard-section";
import { planDashboard, visibleWorkLines, type DashboardPanelKey } from "./panels";
import { parseDashboardPeriod } from "./period";
import { PeriodSelect, PeriodSelectFallback } from "./period-select";
import { RecentOrders, RecentOrdersSkeleton } from "./recent-orders";
import { SalesFigures, SalesFiguresSkeleton } from "./sales-figures";
import { WorkWaiting, WorkWaitingSkeleton } from "./work-waiting";

/** The overview's grid: one column, two from xl for the panels that pair up. */
const GRID_CLASSES = "grid gap-10 lg:gap-12 xl:grid-cols-2 xl:items-start";

interface PanelSlot {
  index: number;
  isWide: boolean;
  access: StaffAccess;
  searchParams: Promise<RawSearchParams>;
}

/** Reads the period from the URL (request data), so the select streams in under its <Suspense>. */
async function PeriodControl({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const period = parseDashboardPeriod(await searchParams);
  return <PeriodSelect period={period} />;
}

/**
 * Each panel with its own <Suspense> and numbered skeleton. The period select scopes the sales
 * figures, the daily revenue and the best sellers, so it sits with the sales and shows with them.
 */
const PANELS: Readonly<Record<DashboardPanelKey, (slot: PanelSlot) => ReactNode>> = {
  sales: ({ index, searchParams }) => (
    <DashboardSection
      id="overview-sales"
      index={index}
      title="Sales"
      actions={
        <Suspense fallback={<PeriodSelectFallback />}>
          <PeriodControl searchParams={searchParams} />
        </Suspense>
      }
    >
      <Suspense fallback={<SalesFiguresSkeleton />}>
        <SalesFigures searchParams={searchParams} />
      </Suspense>
    </DashboardSection>
  ),
  "daily-revenue": ({ index, searchParams }) => (
    <Suspense fallback={<DailyRevenueSkeleton index={index} />}>
      <DailyRevenue searchParams={searchParams} index={index} />
    </Suspense>
  ),
  "best-sellers": ({ index, access, searchParams }) => (
    <Suspense fallback={<BestSellersSkeleton index={index} />}>
      <BestSellers searchParams={searchParams} index={index} canOpenProducts={can(access, "products.view")} />
    </Suspense>
  ),
  "work-waiting": ({ index, access }) => (
    <Suspense fallback={<WorkWaitingSkeleton index={index} lines={visibleWorkLines(access)} />}>
      <WorkWaiting index={index} />
    </Suspense>
  ),
  "recent-orders": ({ index }) => (
    <Suspense fallback={<RecentOrdersSkeleton index={index} />}>
      <RecentOrders index={index} />
    </Suspense>
  ),
  "your-access": ({ index, isWide }) => (
    <Suspense fallback={<YourAccessPanelSkeleton index={index} />}>
      <YourAccessPanel index={index} isWide={isWide} />
    </Suspense>
  ),
};

export interface DashboardBodyProps {
  searchParams: Promise<RawSearchParams>;
}

/**
 * Everything of the overview below its header, as the signed-in role may see it: the period's sales
 * (figures, revenue by day, best sellers) with reports.view, the work waiting line by line with the
 * view key of each list, the recent orders with orders.view, and the role's own access for everyone.
 * It reads the session once, plans the panels (panels.ts) and numbers them by what shows. A role
 * that opens no figure gets a word on why, then its access. The panels hide; none of them refuses,
 * so the overview never turns into a 404. Request data: render it under <Suspense> with
 * OverviewSkeleton, which shows nothing that depends on the role.
 */
export async function DashboardBody({ searchParams }: DashboardBodyProps) {
  const { access } = await requireStaff();
  const { panels, hasFigures } = planDashboard(access);
  return (
    <div className={GRID_CLASSES}>
      {hasFigures ? null : (
        <EmptyState
          title="Your role opens no figures here."
          description="Use the navigation to reach your areas."
          className="xl:col-span-2"
        />
      )}
      {panels.map((plan) => (
        <div key={plan.key} className={cn("flex min-w-0 flex-col", !plan.isHalf && "xl:col-span-2")}>
          {PANELS[plan.key]({ index: plan.index, isWide: !plan.isHalf, access, searchParams })}
        </div>
      ))}
    </div>
  );
}

/** An unlabeled frame: the outline of a panel, with no title or number to give a role away. */
function FrameSkeleton({ bodyClassName, className }: { bodyClassName: string; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col border border-line", className)}>
      <div className="flex min-h-11 items-center border-b border-line px-4 md:px-5">
        <Skeleton className="h-3 w-28" />
      </div>
      <div className="p-4 md:p-5">
        <Skeleton className={cn("w-full", bodyClassName)} />
      </div>
    </div>
  );
}

/**
 * The overview while the session is read: plain frames, the same for every role, so the static
 * shell names no panel, numbers none and counts none.
 */
export function OverviewSkeleton() {
  return (
    <div role="status" className={GRID_CLASSES}>
      <VisuallyHidden>Loading the overview</VisuallyHidden>
      <FrameSkeleton bodyClassName="h-40" className="xl:col-span-2" />
      <FrameSkeleton bodyClassName="h-56" />
      <FrameSkeleton bodyClassName="h-56" />
    </div>
  );
}
