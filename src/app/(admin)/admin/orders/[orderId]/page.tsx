import type { Metadata } from "next";
import { Suspense } from "react";

import { OrderSheet, OrderSheetSkeleton } from "@/components/admin/orders/order-sheet";

export const metadata: Metadata = {
  title: "Order",
};

/**
 * One order's sheet. The id is a runtime param (orders are private, none is listed ahead of time)
 * and the order is request data, so both are read under the page's <Suspense>. Its steps re-render
 * the page in place through their Server Actions.
 */
export default function AdminOrderPage({ params }: PageProps<"/admin/orders/[orderId]">) {
  return (
    <Suspense fallback={<OrderSheetSkeleton />}>
      <OrderSheet params={params} />
    </Suspense>
  );
}
