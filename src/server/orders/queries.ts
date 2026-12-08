import "server-only";

import { io } from "next/cache";

import { routes } from "@/config/routes";
import { isOrderNumber, normalizeOrderNumber } from "@/domain/orders";
import type { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { OrderDetailDTO, OrderHistoryDTO, OrderTrackingDTO } from "@/types/order";

import { toOrderDetailDTO, toOrderSummaryDTO, toOrderTrackingDTO, type OrderAudience } from "./mappers";
import { orderDetailSelect, orderSummarySelect, type OrderDetailRow } from "./selects";

export const ORDER_HISTORY_PAGE_SIZE = 10;

/** One order with everything its detail page shows, or null. */
export function loadOrderRow(where: Prisma.OrderWhereUniqueInput): Promise<OrderDetailRow | null> {
  return db.order.findUnique({ where, select: orderDetailSelect });
}

export async function loadOrderDetail(orderId: string, audience: OrderAudience): Promise<OrderDetailDTO | null> {
  const row = await loadOrderRow({ id: orderId });
  return row ? toOrderDetailDTO(row, audience) : null;
}

/** One order with its tracking timeline, or null. The caller decides who may see it. */
export async function loadOrderTracking(
  where: Prisma.OrderWhereUniqueInput,
  audience: OrderAudience,
): Promise<OrderTrackingDTO | null> {
  const row = await loadOrderRow(where);
  return row ? toOrderTrackingDTO(row, audience) : null;
}

function toPage(requested: number): number {
  return Number.isInteger(requested) && requested > 0 ? requested : 1;
}

/**
 * The signed-in customer's orders, newest first. Signed out: redirects to sign-in (the identity is
 * checked here as well as on the page). Request-time: render it inside `<Suspense>`.
 */
export async function getOrderHistory(page = 1): Promise<OrderHistoryDTO> {
  const user = await requireUser(routes.accountOrders());
  await io();
  const where: Prisma.OrderWhereInput = { userId: user.id };
  const total = await db.order.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / ORDER_HISTORY_PAGE_SIZE));
  const current = Math.min(toPage(page), pageCount);
  const rows = await db.order.findMany({
    where,
    orderBy: [{ placedAt: "desc" }, { id: "desc" }],
    skip: (current - 1) * ORDER_HISTORY_PAGE_SIZE,
    take: ORDER_HISTORY_PAGE_SIZE,
    select: orderSummarySelect,
  });
  return {
    items: rows.map(toOrderSummaryDTO),
    total,
    page: current,
    pageSize: ORDER_HISTORY_PAGE_SIZE,
    pageCount,
  };
}

/**
 * One of the signed-in customer's orders with its tracking timeline. Null when the number is malformed,
 * unknown or belongs to someone else (the page answers notFound() for all three, so it reveals nothing).
 * Signed out: redirects to sign-in. Request-time: render it inside `<Suspense>`.
 */
export async function getOrderForCurrentUser(orderNumber: string): Promise<OrderTrackingDTO | null> {
  const number = normalizeOrderNumber(orderNumber);
  const user = await requireUser(routes.accountOrder(number));
  await io();
  if (!isOrderNumber(number)) return null;
  const row = await loadOrderRow({ number });
  if (!row || row.userId !== user.id) return null;
  return toOrderTrackingDTO(row, "customer");
}
