import "server-only";

import type { TransitionPlan } from "@/domain/orders";
import type { Prisma } from "@/generated/prisma/client";
import { compareLockOrder } from "@/server/db/dialect";

/**
 * The database side of an order transition, run inside one interactive transaction. The rules (what
 * may change, which side effects follow) come from `planOrderTransition` in src/domain/orders; this
 * module only writes them down.
 */
export const transitionStateSelect = {
  id: true,
  status: true,
  paymentStatus: true,
  fulfillmentStatus: true,
  paidAt: true,
  shippedAt: true,
  deliveredAt: true,
  cancelledAt: true,
  couponId: true,
  carrier: true,
  trackingNumber: true,
  items: { select: { variantId: true, productId: true, productSlug: true, quantity: true } },
  payments: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: { id: true, provider: true, providerRef: true, status: true },
  },
} satisfies Prisma.OrderSelect;

export type TransitionStateRow = Prisma.OrderGetPayload<{ select: typeof transitionStateSelect }>;

/** Thrown inside the transaction when another request changed the order after it was read. */
export class StaleOrderError extends Error {
  constructor() {
    super("The order changed while it was being updated.");
    this.name = "StaleOrderError";
  }
}

/** Timeline entries and columns that are not part of the state machine (tracking details, notes). */
export interface DetailChanges {
  carrier: string | null;
  trackingNumber: string | null;
  events: Array<{ type: string; message: string }>;
}

export interface TransitionWrite {
  current: TransitionStateRow;
  plan: TransitionPlan;
  details: DetailChanges;
  actorId: string | null;
  payment?: { method?: string; failureReason?: string };
}

/** Compare-and-swap on the three status fields, so two concurrent changes cannot both apply. */
async function claimOrder(tx: Prisma.TransactionClient, { current, plan, details }: TransitionWrite): Promise<void> {
  const { next } = plan;
  const claimed = await tx.order.updateMany({
    where: {
      id: current.id,
      status: current.status,
      paymentStatus: current.paymentStatus,
      fulfillmentStatus: current.fulfillmentStatus,
    },
    data: {
      status: next.status,
      paymentStatus: next.paymentStatus,
      fulfillmentStatus: next.fulfillmentStatus,
      paidAt: next.paidAt,
      shippedAt: next.shippedAt,
      deliveredAt: next.deliveredAt,
      cancelledAt: next.cancelledAt,
      carrier: details.carrier,
      trackingNumber: details.trackingNumber,
    },
  });
  if (claimed.count === 0) throw new StaleOrderError();
}

async function recordEvents(tx: Prisma.TransactionClient, write: TransitionWrite): Promise<void> {
  const orderId = write.current.id;
  const rows: Prisma.OrderEventCreateManyInput[] = [
    ...write.plan.events.map((event) => ({ orderId, actorId: write.actorId, ...event })),
    ...write.details.events.map((event) => ({ orderId, actorId: write.actorId, ...event })),
  ];
  if (rows.length > 0) await tx.orderEvent.createMany({ data: rows });
}

/** The latest payment mirrors the order's payment status, plus what the provider reported. */
async function updatePayment(tx: Prisma.TransactionClient, { current, plan, payment }: TransitionWrite): Promise<void> {
  const latest = current.payments[0];
  const status = plan.next.paymentStatus;
  if (!latest || (status === latest.status && !payment)) return;
  await tx.payment.update({
    where: { id: latest.id },
    data: {
      status,
      ...(payment?.method ? { method: payment.method } : {}),
      ...(payment?.failureReason ? { failureReason: payment.failureReason } : {}),
    },
  });
}

/**
 * Units go back on the shelf and the sale no longer counts towards best sellers. Rows are written in the
 * order checkout takes them (inventory by variant id, then products by id; see writeOrder in
 * src/server/checkout/order-transaction.ts), so a cancellation and a checkout never deadlock.
 */
async function restoreStock(tx: Prisma.TransactionClient, items: TransitionStateRow["items"]): Promise<void> {
  const shelved = items.flatMap(({ variantId, quantity }) => (variantId ? [{ variantId, quantity }] : []));
  for (const { variantId, quantity } of shelved.sort((a, b) => compareLockOrder(a.variantId, b.variantId))) {
    await tx.inventory.updateMany({ where: { variantId }, data: { quantity: { increment: quantity } } });
  }
  const sold = items.flatMap(({ productId, quantity }) => (productId ? [{ productId, quantity }] : []));
  for (const { productId, quantity } of sold.sort((a, b) => compareLockOrder(a.productId, b.productId))) {
    await tx.product.updateMany({
      where: { id: productId, salesCount: { gte: quantity } },
      data: { salesCount: { decrement: quantity } },
    });
  }
}

export async function writeTransition(tx: Prisma.TransactionClient, write: TransitionWrite): Promise<void> {
  await claimOrder(tx, write);
  await recordEvents(tx, write);
  await updatePayment(tx, write);
  if (write.plan.shouldRestoreStock) await restoreStock(tx, write.current.items);
  if (write.plan.shouldReleaseCoupon && write.current.couponId) {
    // The redemption is given back; the guard keeps a hand-edited count from going negative.
    await tx.coupon.updateMany({
      where: { id: write.current.couponId, usageCount: { gt: 0 } },
      data: { usageCount: { decrement: 1 } },
    });
  }
}
