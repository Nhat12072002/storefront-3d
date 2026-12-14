import "server-only";

import { io } from "next/cache";

import { can } from "@/domain/access/can";
import { ContactStatus, OrderStatus, ReviewStatus } from "@/generated/prisma/enums";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Permission, StaffAccess } from "@/types/access";

/** Orders paid for and not yet handed to the carrier: the packing queue. */
export const ORDER_STATUSES_TO_FULFIL: readonly OrderStatus[] = [OrderStatus.PAID, OrderStatus.PROCESSING];

/** Each count is null when the role may not open the section it sits beside. */
export interface AdminNavCounts {
  /** Orders PAID or PROCESSING, waiting for fulfilment. Needs orders.view. */
  ordersToFulfil: number | null;
  /** Contact messages nobody has opened yet (status NEW). Needs messages.view. */
  newMessages: number | null;
  /** Reviews waiting for moderation (status PENDING): the store shows none of them yet. Needs reviews.view. */
  reviewsPending: number | null;
}

/** The count when the role holds `key`, else null without touching the database. */
function countWith(access: StaffAccess, key: Permission, count: () => Promise<number>): Promise<number | null> {
  return can(access, key) ? count() : Promise.resolve(null);
}

/**
 * The counts printed beside the admin navigation, each only for a role that may open its section:
 * a count is how many records wait there, so it is as much the section's data as the list is. A
 * count the role may not see is never queried. Three small counts: orders and messages are served
 * by an index (Order.status, ContactMessage.status + createdAt); reviews have no index that leads
 * with the status, so their count scans the table, which stays small at a few reviews per product.
 * Request-time: render the caller under <Suspense>. The admin layout persists across navigations,
 * so the counts refresh on a full load and whenever a Server Action re-renders the route (updateTag
 * or refresh after a change).
 */
export async function getAdminNavCounts(): Promise<AdminNavCounts> {
  const { access } = await requireStaff();
  await io();
  const [ordersToFulfil, newMessages, reviewsPending] = await Promise.all([
    countWith(access, "orders.view", () => db.order.count({ where: { status: { in: [...ORDER_STATUSES_TO_FULFIL] } } })),
    countWith(access, "messages.view", () => db.contactMessage.count({ where: { status: ContactStatus.NEW } })),
    countWith(access, "reviews.view", () => db.review.count({ where: { status: ReviewStatus.PENDING } })),
  ]);
  return { ordersToFulfil, newMessages, reviewsPending };
}
