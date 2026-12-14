import type { Metadata } from "next";
import { Suspense } from "react";

import { DashboardBody, OverviewSkeleton } from "@/components/admin/dashboard";
import { AdminPageHeader } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Overview",
};

type AdminOverviewPageProps = PageProps<"/admin">;

/**
 * The admin's first page, open to every staff role: the period's sales against the period before it
 * (figures, revenue day by day, best sellers), then what is waiting, the latest orders and the
 * reader's own access, each as the role may see it. The header is static and the same for everyone,
 * so its lead promises nothing a role may lack; everything below it depends on the role and renders
 * under one <Suspense> (DashboardBody), which checks the session and numbers the panels it shows. The
 * period (`?period=7`, 30 by default) scopes the sales parts only.
 */
export default function AdminOverviewPage({ searchParams }: AdminOverviewPageProps) {
  return (
    <>
      <AdminPageHeader section="overview" title="Overview" lead="What is waiting, and how the shop is doing." />
      <Suspense fallback={<OverviewSkeleton />}>
        <DashboardBody searchParams={searchParams} />
      </Suspense>
    </>
  );
}
