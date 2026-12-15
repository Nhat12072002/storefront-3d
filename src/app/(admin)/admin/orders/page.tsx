import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/kit";
import { OrderListSkeleton, OrderListView } from "@/components/admin/orders/order-list";
import { requirePermission } from "@/lib/auth";
import { ORDER_LIST } from "@/lib/validation/admin/orders";
import { listAdminOrders } from "@/server/admin";

export const metadata: Metadata = {
  title: "Orders",
};

type AdminOrdersPageProps = PageProps<"/admin/orders">;

/** Reads the session, the list's URL state and one page of orders: request data, under Suspense. */
async function OrderList({ searchParams }: Pick<AdminOrdersPageProps, "searchParams">) {
  await requirePermission("orders.view");
  const query = ORDER_LIST.parse(await searchParams);
  const result = await listAdminOrders(query);
  return <OrderListView query={query} result={result} />;
}

/** Every order of the store, newest first: search, filters, sorts and pages, all in the URL. */
export default function AdminOrdersPage({ searchParams }: AdminOrdersPageProps) {
  return (
    <>
      <AdminPageHeader
        section="orders"
        title="Orders"
        lead="Every order placed in the store, newest first. Open one to see where it stands and what happened to it."
      />
      <Suspense fallback={<OrderListSkeleton />}>
        <OrderList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
