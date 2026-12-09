import "server-only";

import { io } from "next/cache";

import { ContactStatus, OrderStatus } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

/** Orders paid for and not yet handed to the carrier: the packing queue. */
export const ORDER_STATUSES_TO_FULFIL: readonly OrderStatus[] = [OrderStatus.PAID, OrderStatus.PROCESSING];

export interface AdminNavCounts {
  /** Orders PAID or PROCESSING, waiting for fulfilment. */
  ordersToFulfil: number;
  /** Contact messages nobody has opened yet (status NEW). */
  newMessages: number;
}

/**
 * The counts printed beside the admin navigation. Two small counts, each served by an index
 * (Order.status, ContactMessage.status + createdAt). Request-time: render the caller under
 * <Suspense>. The admin layout persists across navigations, so the counts refresh on a full load
 * and whenever a Server Action re-renders the route (updateTag or refresh after a change).
 */
export async function getAdminNavCounts(): Promise<AdminNavCounts> {
  await requireAdmin();
  await io();
  const [ordersToFulfil, newMessages] = await Promise.all([
    db.order.count({ where: { status: { in: [...ORDER_STATUSES_TO_FULFIL] } } }),
    db.contactMessage.count({ where: { status: ContactStatus.NEW } }),
  ]);
  return { ordersToFulfil, newMessages };
}
