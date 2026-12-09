import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPageHeader, formatCount, StatGrid, StatGridSkeleton, StatTile } from "@/components/admin/kit";
import { routes } from "@/config/routes";
import { requireAdmin } from "@/lib/auth";
import { getAdminNavCounts } from "@/server/admin";

export const metadata: Metadata = {
  title: "Overview",
};

/** The work waiting across the store. Reads the session and live counts, so it streams in. */
async function WaitingWork() {
  await requireAdmin();
  const counts = await getAdminNavCounts();
  return (
    <StatGrid label="Work waiting" columns={2}>
      <StatTile
        label="Orders to fulfil"
        value={formatCount(counts.ordersToFulfil)}
        note="Paid or being packed, not yet with the carrier."
        href={routes.adminOrders()}
      />
      <StatTile
        label="New messages"
        value={formatCount(counts.newMessages)}
        note="Sent through the contact form and not opened yet."
        href={routes.adminMessages()}
      />
    </StatGrid>
  );
}

/** The admin's first page: what needs doing. The dashboard replaces this placeholder. */
export default function AdminOverviewPage() {
  return (
    <>
      <AdminPageHeader
        section="overview"
        title="Overview"
        lead="What is waiting across the store: orders to send out and messages to answer."
      />
      <Suspense fallback={<StatGridSkeleton tiles={2} columns={2} />}>
        <WaitingWork />
      </Suspense>
    </>
  );
}
