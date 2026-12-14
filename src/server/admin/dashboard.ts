import "server-only";

import { io } from "next/cache";
import { cache } from "react";

import { WORK_WAITING_ACCESS, type WorkWaitingLine } from "@/components/admin/dashboard/panels";
import type { DashboardPeriod } from "@/components/admin/dashboard/period";
import { can } from "@/domain/access/can";
import { Prisma } from "@/generated/prisma/client";
import { ContactStatus, OrderStatus, ProductStatus, ReviewStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDefined } from "@/lib/utils";
import { utcDayOf } from "@/server/db/dialect";
import { parseAddressSnapshot } from "@/server/orders/mappers";
import type { AccessRequirement, StaffSession } from "@/types/access";

import { ORDER_STATUSES_TO_FULFIL } from "./nav-counts";

/**
 * The figures of the admin dashboard. Every read aggregates in the database (sums, counts, groups)
 * and returns plain DTOs with ISO dates. Request-time: render the callers under <Suspense>.
 *
 * What counts as a sale: an order paid for (`paidAt` set) that is still PAID, PROCESSING, SHIPPED
 * or DELIVERED. Refunds in this schema are whole: a refunded order becomes REFUNDED, and an order
 * cancelled after payment becomes CANCELLED with its payment refunded. Leaving both out is what
 * "net of refunds" can mean here; an order refunded later drops out of the day it was paid on.
 * Days are UTC days, like every date the admin prints.
 *
 * Each read checks what it shows: the sales, the daily revenue and the best sellers need
 * reports.view, the recent orders orders.view, and each line of the work waiting the view key of the
 * list it counts (WORK_WAITING_ACCESS). The overview renders only the panels a role may see, so a
 * refusal here is the second line, never what hides a panel.
 *
 * `now` exists for tests. Pages leave it out, and every service of one render then shares one
 * reading of the clock (`requestNow`), so the panels of a page cover the same days even when the
 * request straddles midnight UTC.
 */

/** Order statuses whose money the store has and keeps. */
export const SALE_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.PROCESSING,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
];

export const RECENT_ORDER_LIMIT = 8;
export const BEST_SELLER_LIMIT = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A stretch of time: `start` included, `end` left out. */
export interface DashboardWindow {
  start: Date;
  end: Date;
}

export interface DashboardWindows {
  period: DashboardPeriod;
  current: DashboardWindow;
  previous: DashboardWindow;
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function shiftDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** "2026-12-03": the UTC day of a moment. */
function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * The period and the one it is set against. The period is the last `period` days counting today,
 * from midnight on its first day up to `now`. The previous period is the same stretch `period`
 * days earlier, cut at the same time of day, so a morning's sales are never set against a whole
 * day.
 */
export function dashboardWindows(period: DashboardPeriod, now: Date): DashboardWindows {
  const start = shiftDays(startOfUtcDay(now), -(period - 1));
  return {
    period,
    current: { start, end: now },
    previous: { start: shiftDays(start, -period), end: shiftDays(now, -period) },
  };
}

function saleWhere(window: DashboardWindow): Prisma.OrderWhereInput {
  return { paidAt: { gte: window.start, lt: window.end }, status: { in: [...SALE_STATUSES] } };
}

/** Every read: the requirement first, then out of the prerender (the SQLite driver is synchronous). */
async function beginRead(requirement: AccessRequirement): Promise<StaffSession> {
  const staff = await requirePermission(requirement);
  await io();
  return staff;
}

/**
 * The clock, read once per render: React memoises it for the render pass, so every panel of one
 * dashboard builds its windows from the same moment. Outside a render (tests, actions) each call
 * reads the clock again. `io()` comes first, so the prerender stops before the time is read.
 */
const requestNow = cache(async (): Promise<Date> => {
  await io();
  return new Date();
});

/** The sales reads: reports.view, then the clock. */
async function readClock(now: Date | undefined): Promise<Date> {
  await beginRead("reports.view");
  return now ?? (await requestNow());
}

// ───────────────────────────── Key figures ─────────────────────────────

export interface SalesFigures {
  /** What the sales were paid in full, tax and shipping included, in cents. */
  revenue: number;
  orders: number;
  /** Revenue over orders, rounded to the cent; null without orders. */
  averageOrderValue: number | null;
  /** Customer accounts opened: accounts without a staff role, never guest checkouts. */
  newCustomers: number;
}

export interface DashboardSales {
  period: DashboardPeriod;
  /** The UTC days the period runs from and to: "2026-11-11", "2026-12-10" (today). */
  firstDay: string;
  lastDay: string;
  current: SalesFigures;
  previous: SalesFigures;
}

async function readSalesFigures(window: DashboardWindow): Promise<SalesFigures> {
  const [sales, newCustomers] = await Promise.all([
    db.order.aggregate({ where: saleWhere(window), _sum: { grandTotal: true }, _count: { _all: true } }),
    // A customer is an account without a staff role (the legacy role column is only a mirror).
    db.user.count({ where: { staffMembership: { is: null }, createdAt: { gte: window.start, lt: window.end } } }),
  ]);
  const revenue = sales._sum.grandTotal ?? 0;
  const orders = sales._count._all;
  return { revenue, orders, averageOrderValue: orders > 0 ? Math.round(revenue / orders) : null, newCustomers };
}

/** Revenue, orders, average order value and new customers of the period and of the one before. */
export async function getDashboardSales(period: DashboardPeriod, now?: Date): Promise<DashboardSales> {
  const windows = dashboardWindows(period, await readClock(now));
  const [current, previous] = await Promise.all([
    readSalesFigures(windows.current),
    readSalesFigures(windows.previous),
  ]);
  return {
    period,
    firstDay: utcDay(windows.current.start),
    lastDay: utcDay(windows.current.end),
    current,
    previous,
  };
}

// ───────────────────────────── Daily revenue ─────────────────────────────

export interface DailyRevenuePoint {
  /** The UTC day: "2026-12-03". */
  day: string;
  revenue: number;
  orders: number;
}

export interface DashboardDailyRevenue {
  period: DashboardPeriod;
  /** One point per day of the period, oldest first, days without sales included; the last is today. */
  points: DailyRevenuePoint[];
}

interface DailyRevenueRow {
  day: string;
  revenue: number | bigint | null;
  orders: number | bigint;
}

/**
 * The period's sales summed per UTC day. Prisma cannot group by a computed day, so this is a raw
 * query, with the day written per database (utcDayOf) and returned as "YYYY-MM-DD" text by both.
 */
export async function getDailyRevenue(period: DashboardPeriod, now?: Date): Promise<DashboardDailyRevenue> {
  const { current } = dashboardWindows(period, await readClock(now));
  const day = utcDayOf(Prisma.sql`"paidAt"`);
  const rows = await db.$queryRaw<DailyRevenueRow[]>(Prisma.sql`
    SELECT ${day} AS "day", SUM("grandTotal") AS "revenue", COUNT(*) AS "orders"
    FROM "Order"
    WHERE "paidAt" >= ${current.start}
      AND "paidAt" < ${current.end}
      AND "status" IN (${Prisma.join([...SALE_STATUSES])})
    GROUP BY ${day}
  `);
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const points = Array.from({ length: period }, (_, index): DailyRevenuePoint => {
    const day = utcDay(shiftDays(current.start, index));
    const row = byDay.get(day);
    return { day, revenue: Number(row?.revenue ?? 0), orders: Number(row?.orders ?? 0) };
  });
  return { period, points };
}

// ───────────────────────────── Best sellers ─────────────────────────────

export interface BestSeller {
  productId: string;
  /** The product's name now, or the name it sold under when it has been deleted since. */
  name: string;
  /** False when the product no longer exists: the row has nothing to link to. */
  isListed: boolean;
  units: number;
  /** Item totals before order discounts, without shipping and tax, in cents. */
  revenue: number;
}

/** The period's best-selling products by units sold (then by revenue), with what they brought in. */
export async function getBestSellers(
  period: DashboardPeriod,
  now?: Date,
  limit: number = BEST_SELLER_LIMIT,
): Promise<BestSeller[]> {
  const { current } = dashboardWindows(period, await readClock(now));
  const groups = await db.orderItem.groupBy({
    by: ["productId"],
    where: { productId: { not: null }, order: saleWhere(current) },
    _sum: { quantity: true, lineTotal: true },
    orderBy: [{ _sum: { quantity: "desc" } }, { _sum: { lineTotal: "desc" } }, { productId: "asc" }],
    take: limit,
  });
  const productIds = groups.map((group) => group.productId).filter(isDefined);
  if (productIds.length === 0) return [];

  const products = await db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true } });
  const names = new Map(products.map((product) => [product.id, product.name]));
  const deletedIds = productIds.filter((id) => !names.has(id));
  const soldAs =
    deletedIds.length > 0
      ? await db.orderItem.findMany({
          where: { productId: { in: deletedIds } },
          distinct: ["productId"],
          select: { productId: true, productName: true },
        })
      : [];
  const snapshotNames = new Map(soldAs.map((item) => [item.productId, item.productName]));

  return productIds.map((productId, index) => ({
    productId,
    name: names.get(productId) ?? snapshotNames.get(productId) ?? "Deleted product",
    isListed: names.has(productId),
    units: groups[index]._sum.quantity ?? 0,
    revenue: groups[index]._sum.lineTotal ?? 0,
  }));
}

// ───────────────────────────── Recent orders ─────────────────────────────

export interface RecentOrder {
  id: string;
  number: string;
  /** The name on the shipping address: guests have no account to name them. */
  customerName: string;
  email: string;
  status: OrderStatus;
  grandTotal: number;
  currency: string;
  placedAt: string;
}

/** The last orders placed, whatever their state, newest first. Needs orders.view. */
export async function getRecentOrders(limit: number = RECENT_ORDER_LIMIT): Promise<RecentOrder[]> {
  await beginRead("orders.view");
  const rows = await db.order.findMany({
    orderBy: [{ placedAt: "desc" }, { id: "desc" }],
    take: limit,
    select: {
      id: true,
      number: true,
      email: true,
      status: true,
      grandTotal: true,
      currency: true,
      placedAt: true,
      shippingAddress: true,
    },
  });
  return rows.map((row) => {
    const address = parseAddressSnapshot(row.shippingAddress);
    return {
      id: row.id,
      number: row.number,
      customerName: `${address.firstName} ${address.lastName}`.trim(),
      email: row.email,
      status: row.status,
      grandTotal: row.grandTotal,
      currency: row.currency,
      placedAt: row.placedAt.toISOString(),
    };
  });
}

// ───────────────────────────── Work waiting ─────────────────────────────

/** Each count is null when the role may not see it (WORK_WAITING_ACCESS): the line is then left out. */
export interface DashboardWorkWaiting extends Record<WorkWaitingLine, number | null> {
  /** Orders paid for and waiting to be packed (PAID). Needs orders.view. */
  ordersToPack: number | null;
  /** Orders being packed (PROCESSING). With the ones to pack: the navigation's "to fulfil". Needs orders.view. */
  ordersBeingPacked: number | null;
  /** Contact messages nobody has opened yet (NEW). Needs messages.view. */
  newMessages: number | null;
  /** Reviews waiting for moderation (PENDING). Needs reviews.view. */
  reviewsPending: number | null;
  /** Published products that still sell but have a variant at or under its threshold. Needs products.view. */
  productsLowOnStock: number | null;
  /** Published products with nothing left to sell. Needs products.view. */
  productsSoldOut: number | null;
}

interface StockLevelRow {
  low: number | bigint | null;
  out: number | bigint | null;
}

/**
 * Published (ACTIVE) products by stock level, with the rule of the product list's stock filter
 * (src/server/admin/catalog/product-list.ts), so each count matches the list it links to: a product
 * is sold out when none of its variants has a unit to sell (on hand minus reserved), and low when it
 * still sells but a variant is at or under its threshold (a sold-out or never stocked variant
 * included). Raw SQL because the rule sums arithmetic over the variants; it keeps to what SQLite and
 * PostgreSQL share.
 */
async function countProductsByStock(): Promise<{ low: number; out: number }> {
  const available = Prisma.sql`(CASE WHEN COALESCE(i."quantity", 0) - COALESCE(i."reserved", 0) > 0
    THEN COALESCE(i."quantity", 0) - COALESCE(i."reserved", 0) ELSE 0 END)`;
  const [row] = await db.$queryRaw<StockLevelRow[]>(Prisma.sql`
    SELECT
      SUM(CASE WHEN "stock" > 0 AND "lowVariants" > 0 THEN 1 ELSE 0 END) AS "low",
      SUM(CASE WHEN "stock" = 0 THEN 1 ELSE 0 END) AS "out"
    FROM (
      SELECT
        COALESCE(SUM(${available}), 0) AS "stock",
        COALESCE(SUM(CASE WHEN v."id" IS NOT NULL AND ${available} <= COALESCE(i."lowStockThreshold", 0)
          THEN 1 ELSE 0 END), 0) AS "lowVariants"
      FROM "Product" p
      LEFT JOIN "ProductVariant" v ON v."productId" = p."id"
      LEFT JOIN "Inventory" i ON i."variantId" = v."id"
      WHERE p."status" = ${ProductStatus.ACTIVE}
      GROUP BY p."id"
    ) AS "levels"
  `);
  return { low: Number(row?.low ?? 0), out: Number(row?.out ?? 0) };
}

/** Orders waiting for fulfilment, by the step they wait at. */
async function countOrdersToFulfil(): Promise<{ toPack: number; beingPacked: number }> {
  const groups = await db.order.groupBy({
    by: ["status"],
    where: { status: { in: [...ORDER_STATUSES_TO_FULFIL] } },
    _count: { _all: true },
  });
  const at = (status: OrderStatus) => groups.find((group) => group.status === status)?._count._all ?? 0;
  return { toPack: at(OrderStatus.PAID), beingPacked: at(OrderStatus.PROCESSING) };
}

/**
 * What is waiting across the store, each count matching one filter of a list: orders by the step
 * they wait at, unopened messages, reviews to moderate, and products to restock. Any staff role
 * may ask; each count is read only for a role that may open its list, and is null otherwise.
 */
export async function getDashboardWorkWaiting(): Promise<DashboardWorkWaiting> {
  const { access } = await beginRead("staff");
  const sees = (line: WorkWaitingLine) => can(access, WORK_WAITING_ACCESS[line]);
  const [orders, newMessages, reviewsPending, stock] = await Promise.all([
    sees("ordersToPack") || sees("ordersBeingPacked") ? countOrdersToFulfil() : undefined,
    sees("newMessages") ? db.contactMessage.count({ where: { status: ContactStatus.NEW } }) : undefined,
    sees("reviewsPending") ? db.review.count({ where: { status: ReviewStatus.PENDING } }) : undefined,
    sees("productsLowOnStock") || sees("productsSoldOut") ? countProductsByStock() : undefined,
  ]);
  const only = (line: WorkWaitingLine, value: number | undefined): number | null =>
    value !== undefined && sees(line) ? value : null;
  return {
    ordersToPack: only("ordersToPack", orders?.toPack),
    ordersBeingPacked: only("ordersBeingPacked", orders?.beingPacked),
    newMessages: only("newMessages", newMessages),
    reviewsPending: only("reviewsPending", reviewsPending),
    productsLowOnStock: only("productsLowOnStock", stock?.low),
    productsSoldOut: only("productsSoldOut", stock?.out),
  };
}
