import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { OrderDetail, OrderDetailSkeleton } from "@/components/account/dashboard/order-detail";
import { PageTransition } from "@/components/motion/page-transition";
import { canCustomerCancel } from "@/domain/orders";
import { getOrderForCurrentUser } from "@/server/orders";

export const metadata: Metadata = {
  title: "Order",
  robots: { index: false, follow: true },
};

type AccountOrderPageProps = PageProps<"/account/orders/[number]">;

/**
 * Reads the order number (a runtime param: orders are private, so none is listed ahead of time) and
 * the order, both request data, under the page's Suspense. An unknown number and another customer's
 * order both answer not found, so the page reveals nothing about orders that are not yours.
 */
async function OrderContent({ params }: Pick<AccountOrderPageProps, "params">) {
  const { number } = await params;
  const tracking = await getOrderForCurrentUser(number);
  if (!tracking) notFound();
  return <OrderDetail tracking={tracking} canCancel={canCustomerCancel(tracking.order)} />;
}

/** One order: its journey, items and totals, and the way to cancel it while nothing is packed. */
export default function AccountOrderPage({ params }: AccountOrderPageProps) {
  return (
    <PageTransition>
      <Suspense fallback={<OrderDetailSkeleton />}>
        <OrderContent params={params} />
      </Suspense>
    </PageTransition>
  );
}
