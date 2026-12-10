import "server-only";

import { io } from "next/cache";

import { ContactStatus, OrderStatus, ReviewStatus } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

/** Orders paid for and not yet handed to the carrier: the packing queue. */
export const ORDER_STATUSES_TO_FULFIL: readonly OrderStatus[] = [OrderStatus.PAID, OrderStatus.PROCESSING];

export interface AdminNavCounts {
  /** Orders PAID or PROCESSING, waiting for fulfilment. */
  ordersToFulfil: number;
  /** Contact messages nobody has opened yet (status NEW). */
  newMessages: number;
  /** Reviews waiting for moderation (status PENDING): the store shows none of them yet. */
  reviewsPending: number;
}

/**
 * The counts printed beside the admin navigation. Three small counts: orders and messages are served
 * by an index (Order.status, ContactMessage.status + createdAt); reviews have no index that leads
 * with the status, so their count scans the table, which stays small at a few reviews per product.
 * Request-time: render the caller under <Suspense>. The admin layout persists across navigations,
 * so the counts refresh on a full load and whenever a Server Action re-renders the route (updateTag
 * or refresh after a change).
 */
export async function getAdminNavCounts(): Promise<AdminNavCounts> {
  await requireAdmin();
  await io();
  const [ordersToFulfil, newMessages, reviewsPending] = await Promise.all([
    db.order.count({ where: { status: { in: [...ORDER_STATUSES_TO_FULFIL] } } }),
    db.contactMessage.count({ where: { status: ContactStatus.NEW } }),
    db.review.count({ where: { status: ReviewStatus.PENDING } }),
  ]);
  return { ordersToFulfil, newMessages, reviewsPending };
}
