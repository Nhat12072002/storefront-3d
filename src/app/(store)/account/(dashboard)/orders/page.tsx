import type { Metadata } from "next";
import { Suspense } from "react";

import { OrderHistory, OrderHistorySkeleton } from "@/components/account/dashboard/order-history";
import { PageTransition } from "@/components/motion/page-transition";
import { orderPageSchema } from "@/lib/validation/order";
import { getOrderHistory } from "@/server/orders";

export const metadata: Metadata = {
  title: "Orders",
  robots: { index: false, follow: true },
};

type AccountOrdersPageProps = PageProps<"/account/orders">;

/** Reads `?page=` and the customer's orders (request data), so it streams in under the Suspense. */
async function OrdersContent({ searchParams }: Pick<AccountOrdersPageProps, "searchParams">) {
  const raw = (await searchParams).page;
  const page = orderPageSchema.parse(Array.isArray(raw) ? raw[0] : raw);
  const history = await getOrderHistory(page);
  return <OrderHistory history={history} />;
}

/** Every order of the account, newest first, ten to a page. */
export default function AccountOrdersPage({ searchParams }: AccountOrdersPageProps) {
  return (
    <PageTransition>
      <Suspense fallback={<OrderHistorySkeleton />}>
        <OrdersContent searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}
