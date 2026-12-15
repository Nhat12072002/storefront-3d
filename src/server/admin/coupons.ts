import "server-only";

import { io } from "next/cache";

import { formatCountNoun } from "@/components/admin/kit/format";
import { pageWindow, type AdminListResult, type SortDirection } from "@/components/admin/kit/list-query";
import { normalizeCouponCode } from "@/domain/coupons";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, type DiscountType } from "@/generated/prisma/enums";
import { authorize, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  COUPON_FIELDS,
  couponStateAt,
  endOfDayUtc,
  lastValidDay,
  startOfDayUtc,
  toDateInputValue,
  type CouponInput,
  type CouponListQuery,
  type CouponSort,
  type CouponState,
} from "@/lib/validation/admin/coupons";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { isUniqueConstraintViolation } from "@/server/cart";
import { fail, ok, type ActionResult } from "@/types/action";

/**
 * The coupons of the admin: the list, one coupon with what it has given, and the writes (create,
 * change, disable, delete). The rules a shopper meets stay in src/domain/coupons.ts; this module only
 * stores what the form checked (src/lib/validation/admin/coupons.ts) and keeps the records orders
 * point to. Reads are request-time: render the callers under <Suspense>.
 *
 * Each function checks for itself, on top of the page and the action that call it: reads need
 * `coupons.view`, writes `coupons.manage` (a refusal is returned, as the action would answer it).
 *
 * `now` exists for tests; pages leave it out and the reads take the clock after `io()`.
 */

export interface AdminCouponRow {
  id: string;
  code: string;
  description: string | null;
  type: DiscountType;
  /** Whole percent for PERCENTAGE, cents for FIXED_AMOUNT, 0 for FREE_SHIPPING. */
  value: number;
  /** Cents; caps a percentage. */
  maxDiscount: number | null;
  /** Cents. */
  minSubtotal: number;
  /** ISO 8601. Inclusive. */
  startsAt: string | null;
  /** ISO 8601. Exclusive: the last moment of the last valid day. */
  expiresAt: string | null;
  usageLimit: number | null;
  /** Orders placed with it and not cancelled. */
  usageCount: number;
  isActive: boolean;
  createdAt: string;
  /** Where it stands at the time of the request. */
  state: CouponState;
}

export interface AdminCouponUsage {
  /** Orders that used it, cancelled ones included. While there are any, the coupon cannot be deleted. */
  orderCount: number;
  /** Cents taken off the orders that still count as uses (not cancelled). */
  discountGiven: number;
  lastUsedAt: string | null;
}

export interface AdminCouponDetail extends AdminCouponRow {
  perCustomerLimit: number | null;
  updatedAt: string;
  usage: AdminCouponUsage;
}

/** What a write returns: enough to name the coupon and link to it. */
export interface SavedCoupon {
  id: string;
  code: string;
}

export const COUPON_NOT_FOUND_MESSAGE = "This coupon no longer exists.";

const couponRowSelect = {
  id: true,
  code: true,
  description: true,
  type: true,
  value: true,
  maxDiscount: true,
  minSubtotal: true,
  startsAt: true,
  expiresAt: true,
  usageLimit: true,
  usageCount: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.CouponSelect;

type CouponRowRecord = Prisma.CouponGetPayload<{ select: typeof couponRowSelect }>;

function toCouponRow(row: CouponRowRecord, now: Date): AdminCouponRow {
  return {
    ...row,
    startsAt: row.startsAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    state: couponStateAt(row, now),
  };
}

/** Every read: `coupons.view` first, then out of the prerender (the SQLite driver is synchronous). */
async function readClock(now: Date | undefined): Promise<Date> {
  await requirePermission("coupons.view");
  await io();
  return now ?? new Date();
}

// ───────────────────────────── List ─────────────────────────────

/** The state filter in the database, mirroring couponStateAt case by case. */
const STATE_WHERE: Readonly<Record<CouponState, (now: Date) => Prisma.CouponWhereInput>> = {
  disabled: () => ({ isActive: false }),
  scheduled: (now) => ({ isActive: true, startsAt: { gt: now } }),
  expired: (now) => ({ isActive: true, AND: [hasStarted(now), { expiresAt: { lte: now } }] }),
  "used-up": (now) => ({
    isActive: true,
    AND: [hasStarted(now), hasNotEnded(now), { usageCount: { gte: db.coupon.fields.usageLimit } }],
  }),
  active: (now) => ({
    isActive: true,
    AND: [
      hasStarted(now),
      hasNotEnded(now),
      // A comparison with a NULL limit is never true, so "no limit" is asked for on its own.
      { OR: [{ usageLimit: null }, { usageCount: { lt: db.coupon.fields.usageLimit } }] },
    ],
  }),
};

function hasStarted(now: Date): Prisma.CouponWhereInput {
  return { OR: [{ startsAt: null }, { startsAt: { lte: now } }] };
}

function hasNotEnded(now: Date): Prisma.CouponWhereInput {
  return { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
}

const SORT_ORDER: Readonly<Record<CouponSort, (dir: SortDirection) => Prisma.CouponOrderByWithRelationInput[]>> = {
  created: (dir) => [{ createdAt: dir }, { code: "asc" }],
  code: (dir) => [{ code: dir }],
  uses: (dir) => [{ usageCount: dir }, { code: "asc" }],
};

function couponWhere({ q, filters }: CouponListQuery, now: Date): Prisma.CouponWhereInput {
  const conditions: Prisma.CouponWhereInput[] = [];
  // Codes are stored uppercase, so the search is uppercased the way the cart reads a code.
  if (q) conditions.push({ code: { contains: normalizeCouponCode(q) } });
  if (filters.type) conditions.push({ type: filters.type });
  if (filters.state) conditions.push(STATE_WHERE[filters.state](now));
  return { AND: conditions };
}

/** One page of the coupon list, searched, filtered and sorted in the database. */
export async function listAdminCoupons(
  query: CouponListQuery,
  now?: Date,
): Promise<AdminListResult<AdminCouponRow>> {
  const clock = await readClock(now);
  const where = couponWhere(query, clock);
  const total = await db.coupon.count({ where });
  const window = pageWindow(total, query.page, query.perPage);
  const rows =
    total === 0
      ? []
      : await db.coupon.findMany({
          where,
          orderBy: SORT_ORDER[query.sort](query.dir),
          skip: window.skip,
          take: window.take,
          select: couponRowSelect,
        });
  return {
    items: rows.map((row) => toCouponRow(row, clock)),
    total,
    page: window.page,
    pageCount: window.pageCount,
    perPage: window.take,
  };
}

// ───────────────────────────── One coupon ─────────────────────────────

/** A coupon with what it has given so far, or null when there is no such coupon. */
export async function getAdminCoupon(couponId: string, now?: Date): Promise<AdminCouponDetail | null> {
  const clock = await readClock(now);
  const [coupon, counted, latest] = await Promise.all([
    db.coupon.findUnique({
      where: { id: couponId },
      select: { ...couponRowSelect, perCustomerLimit: true, updatedAt: true, _count: { select: { orders: true } } },
    }),
    // The uses that still count: cancelling an order gives its use back, so its discount drops out too.
    db.order.aggregate({
      where: { couponId, status: { not: OrderStatus.CANCELLED } },
      _sum: { discountTotal: true },
    }),
    db.order.aggregate({ where: { couponId }, _max: { placedAt: true } }),
  ]);
  if (!coupon) return null;

  const { _count, perCustomerLimit, updatedAt, ...row } = coupon;
  return {
    ...toCouponRow(row, clock),
    perCustomerLimit,
    updatedAt: updatedAt.toISOString(),
    usage: {
      orderCount: _count.orders,
      discountGiven: counted._sum.discountTotal ?? 0,
      lastUsedAt: latest._max.placedAt?.toISOString() ?? null,
    },
  };
}

// ───────────────────────────── Writes ─────────────────────────────

/** The stored window of a coupon, kept to the millisecond when the form leaves a day as it was. */
interface StoredWindow {
  startsAt: Date | null;
  expiresAt: Date | null;
}

const NO_STORED_WINDOW: StoredWindow = { startsAt: null, expiresAt: null };

function windowStart(day: string | null, stored: Date | null): Date | null {
  if (!day) return null;
  return stored && toDateInputValue(stored) === day ? stored : startOfDayUtc(day);
}

function windowEnd(day: string | null, stored: Date | null): Date | null {
  if (!day) return null;
  return stored && toDateInputValue(lastValidDay(stored)) === day ? stored : endOfDayUtc(day);
}

function couponData(input: CouponInput, stored: StoredWindow) {
  return {
    code: input.code,
    description: input.description,
    type: input.discount.type,
    value: input.discount.value,
    maxDiscount: input.discount.maxDiscount,
    minSubtotal: input.minSubtotal,
    startsAt: windowStart(input.window.startsOn, stored.startsAt),
    expiresAt: windowEnd(input.window.endsOn, stored.expiresAt),
    usageLimit: input.limits.usageLimit,
    perCustomerLimit: input.limits.perCustomerLimit,
    isActive: input.isActive,
  } satisfies Prisma.CouponCreateInput;
}

function codeTaken(code: string): ActionResult<never> {
  return fail("CONFLICT", `${code} is already a coupon.`, {
    [COUPON_FIELDS.code]: ["Another coupon already uses this code"],
  });
}

async function isCodeTaken(code: string, exceptId?: string): Promise<boolean> {
  const holder = await db.coupon.findUnique({ where: { code }, select: { id: true } });
  return holder !== null && holder.id !== exceptId;
}

/** Store a new coupon. Its code must be free. */
export async function createCoupon(input: CouponInput): Promise<ActionResult<SavedCoupon>> {
  const auth = await authorize("coupons.manage");
  if (!auth.ok) return auth;
  if (await isCodeTaken(input.code)) return codeTaken(input.code);
  try {
    const coupon = await db.coupon.create({ data: couponData(input, NO_STORED_WINDOW), select: { id: true, code: true } });
    return ok(coupon, `${coupon.code} is created.`);
  } catch (error) {
    // Another admin took the code between the check and the write.
    if (isUniqueConstraintViolation(error)) return codeTaken(input.code);
    throw error;
  }
}

function usesSoFar(count: number): string {
  return count === 1 ? "once" : `${count} times`;
}

/**
 * Change a coupon. Its usage count is never written here (checkout keeps it), and a total limit may
 * not go below the uses already made. Orders keep the code and discount they were placed with.
 */
export async function updateCoupon(couponId: string, input: CouponInput): Promise<ActionResult<SavedCoupon>> {
  const auth = await authorize("coupons.manage");
  if (!auth.ok) return auth;
  const stored = await db.coupon.findUnique({
    where: { id: couponId },
    select: { usageCount: true, startsAt: true, expiresAt: true },
  });
  if (!stored) return fail("NOT_FOUND", COUPON_NOT_FOUND_MESSAGE);

  const { usageLimit } = input.limits;
  if (usageLimit !== null && usageLimit < stored.usageCount) {
    const used = stored.usageCount;
    return fail("VALIDATION", CHECK_FIELDS_MESSAGE, {
      [COUPON_FIELDS.usageLimit]: [`It has been used ${usesSoFar(used)}: enter ${used} or more, or leave it empty`],
    });
  }
  if (await isCodeTaken(input.code, couponId)) return codeTaken(input.code);
  try {
    const coupon = await db.coupon.update({
      where: { id: couponId },
      data: couponData(input, stored),
      select: { id: true, code: true },
    });
    return ok(coupon, `${coupon.code} is saved.`);
  } catch (error) {
    if (isUniqueConstraintViolation(error)) return codeTaken(input.code);
    throw error;
  }
}

/** Switch a coupon off: shoppers can no longer apply it, and carts holding it are told it is gone. */
export async function disableCoupon(couponId: string): Promise<ActionResult<SavedCoupon>> {
  const auth = await authorize("coupons.manage");
  if (!auth.ok) return auth;
  const coupon = await db.coupon.findUnique({ where: { id: couponId }, select: { id: true, code: true, isActive: true } });
  if (!coupon) return fail("NOT_FOUND", COUPON_NOT_FOUND_MESSAGE);
  if (coupon.isActive) await db.coupon.update({ where: { id: couponId }, data: { isActive: false } });
  return ok({ id: coupon.id, code: coupon.code }, `${coupon.code} is disabled. Shoppers can no longer use it.`);
}

function usedByOrders(code: string, orderCount: number): ActionResult<never> {
  const orders = formatCountNoun(orderCount, { one: "order", other: "orders" });
  return fail("CONFLICT", `${code} is on ${orders}, so it stays for their records. Disable it instead.`);
}

/**
 * Delete a coupon no order has used. One that orders point to is kept for their records (deleting it
 * would unlink them) and can only be disabled.
 */
export async function deleteCoupon(couponId: string): Promise<ActionResult<SavedCoupon>> {
  const auth = await authorize("coupons.manage");
  if (!auth.ok) return auth;
  const coupon = await db.coupon.findUnique({
    where: { id: couponId },
    select: { id: true, code: true, usageCount: true, _count: { select: { orders: true } } },
  });
  if (!coupon) return fail("NOT_FOUND", COUPON_NOT_FOUND_MESSAGE);
  if (coupon._count.orders > 0) return usedByOrders(coupon.code, coupon._count.orders);

  // The guard is repeated in the delete itself, so an order placed in between keeps its coupon. The
  // usage count is part of it: checkout writes it in the transaction that places the order, and on
  // PostgreSQL a delete waiting for that transaction re-checks the coupon's own columns, not the orders.
  const { count } = await db.coupon.deleteMany({
    where: { id: couponId, usageCount: coupon.usageCount, orders: { none: {} } },
  });
  if (count === 0) {
    const orderCount = await db.order.count({ where: { couponId } });
    return orderCount > 0 ? usedByOrders(coupon.code, orderCount) : fail("NOT_FOUND", COUPON_NOT_FOUND_MESSAGE);
  }
  return ok({ id: coupon.id, code: coupon.code }, `${coupon.code} is deleted.`);
}
