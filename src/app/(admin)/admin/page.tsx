import type { Metadata } from "next";
import { Suspense } from "react";

import {
  BestSellers,
  BestSellersSkeleton,
  DailyRevenue,
  DailyRevenueSkeleton,
  DashboardSection,
  parseDashboardPeriod,
  PeriodSelect,
  PeriodSelectFallback,
  RecentOrders,
  RecentOrdersSkeleton,
  SalesFigures,
  SalesFiguresSkeleton,
  WorkWaiting,
  WorkWaitingSkeleton,
} from "@/components/admin/dashboard";
import { AdminPageHeader } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Overview",
};

type AdminOverviewPageProps = PageProps<"/admin">;

/** Reads the period from the URL (request data), so the select streams in under its <Suspense>. */
async function PeriodControl({ searchParams }: Pick<AdminOverviewPageProps, "searchParams">) {
  const period = parseDashboardPeriod(await searchParams);
  return <PeriodSelect period={period} />;
}

/**
 * The admin's first page, the dashboard: the period's sales against the period before it (figures,
 * revenue day by day, best sellers), then what is waiting and the latest orders. The page is static;
 * the period select and every data part stream in under their own <Suspense>, each checking the
 * admin itself. The period (`?period=7`, 30 by default) scopes the first three parts only.
 */
export default function AdminOverviewPage({ searchParams }: AdminOverviewPageProps) {
  return (
    <>
      <AdminPageHeader
        section="overview"
        title="Overview"
        lead="How the store sells over the period you choose, set against the same number of days before it, and what is waiting to be done."
        actions={
          <Suspense fallback={<PeriodSelectFallback />}>
            <PeriodControl searchParams={searchParams} />
          </Suspense>
        }
      />
      <div className="flex flex-col gap-10 lg:gap-12">
        <DashboardSection id="overview-sales" index={1} title="Sales">
          <Suspense fallback={<SalesFiguresSkeleton />}>
            <SalesFigures searchParams={searchParams} />
          </Suspense>
        </DashboardSection>
        <Suspense fallback={<DailyRevenueSkeleton />}>
          <DailyRevenue searchParams={searchParams} />
        </Suspense>
        <div className="grid gap-10 lg:gap-12 xl:grid-cols-2 xl:items-start">
          <Suspense fallback={<BestSellersSkeleton />}>
            <BestSellers searchParams={searchParams} />
          </Suspense>
          <Suspense fallback={<WorkWaitingSkeleton />}>
            <WorkWaiting />
          </Suspense>
        </div>
        <Suspense fallback={<RecentOrdersSkeleton />}>
          <RecentOrders />
        </Suspense>
      </div>
    </>
  );
}
