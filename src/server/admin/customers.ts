import "server-only";

import { io } from "next/cache";
import { z } from "zod";

import { formatCountNoun, type CountNoun } from "@/components/admin/kit/format";
import { pageWindow, type AdminListResult } from "@/components/admin/kit/list-query";
import { Prisma } from "@/generated/prisma/client";
import { OrderStatus, Role, type ReviewStatus } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import type { CustomerListQuery, CustomerSort } from "@/lib/validation/admin/customers";
import { addressOrderBy, addressSelect } from "@/server/account/mappers";
import type { AddressDTO, CustomerSummaryDTO } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";

/**
 * The customers of the admin: the list with each account's orders aggregated in the database, the
 * customer sheet, and signing a customer out of every device. Reads are request-time: render the
 * callers under <Suspense>.
 *
 * What a customer spent: the grand totals of their orders whose money the store has and keeps (paid,
 * being packed, shipped, delivered). Unpaid, cancelled and refunded orders count as orders placed but
 * add nothing to the spend. Orders are the account's own (`Order.userId`); a guest checkout with the
 * same email is not linked to the account and is not counted.
 */

/** Order statuses whose grand total counts as spend. */
export const SPEND_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.PROCESSING,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
];

/** The customer sheet shows the latest of each, with the total beside them. */
export const CUSTOMER_SHEET_LIMITS = { orders: 20, reviews: 20, sessions: 10 } as const;

/** Every read: the admin first, then out of the prerender (the SQLite driver is synchronous). */
async function beginRead(): Promise<void> {
  await requireAdmin();
  await io();
}

// ───────────────────────────── List ─────────────────────────────

/**
 * One row per account that has ordered: the count of its orders, its spend and its latest order. The
 * list joins it once, so sorting and filtering by these figures run in the database for every page.
 */
const ORDER_TOTALS = Prisma.sql`
  SELECT "userId",
         COUNT(*) AS "orderCount",
         SUM(CASE WHEN "status" IN (${Prisma.join([...SPEND_STATUSES])}) THEN "grandTotal" ELSE 0 END) AS "totalSpent",
         MAX("placedAt") AS "lastOrderAt"
  FROM "Order"
  WHERE "userId" IS NOT NULL
  GROUP BY "userId"`;

/** The sortable columns. Never-ordered accounts read as 0 orders and no spend. */
const SORT_COLUMNS: Readonly<Record<CustomerSort, Prisma.Sql>> = {
  joined: Prisma.sql`u."createdAt"`,
  orders: Prisma.sql`COALESCE(t."orderCount", 0)`,
  spend: Prisma.sql`COALESCE(t."totalSpent", 0)`,
  lastOrder: Prisma.sql`t."lastOrderAt"`,
};

/** `!` escapes LIKE's own wildcards, so a search for "100%" means the text "100%". */
function containsPattern(text: string): string {
  return `%${text.toLowerCase().replace(/[!%_]/g, (character) => `!${character}`)}%`;
}

function customerConditions({ q, filters }: CustomerListQuery): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [];
  if (q) {
    const pattern = containsPattern(q);
    conditions.push(Prisma.sql`(LOWER(u."email") LIKE ${pattern} ESCAPE '!'
      OR LOWER(u."firstName" || ' ' || u."lastName") LIKE ${pattern} ESCAPE '!')`);
  }
  if (filters.role) conditions.push(Prisma.sql`u."role" = ${filters.role}`);
  if (filters.newsletter) conditions.push(Prisma.sql`u."marketingOptIn" = ${filters.newsletter === "yes"}`);
  if (filters.ordered === "yes") conditions.push(Prisma.sql`t."orderCount" IS NOT NULL`);
  if (filters.ordered === "no") conditions.push(Prisma.sql`t."orderCount" IS NULL`);
  return conditions;
}

function customerOrderBy({ sort, dir }: CustomerListQuery): Prisma.Sql {
  const direction = dir === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  // Accounts that never ordered go last both ways; SQLite and PostgreSQL disagree on where NULLs sort.
  const neverOrderedLast = sort === "lastOrder" ? Prisma.sql`(t."lastOrderAt" IS NULL) ASC, ` : Prisma.empty;
  return Prisma.sql`ORDER BY ${neverOrderedLast}${SORT_COLUMNS[sort]} ${direction}, u."createdAt" DESC, u."id" ASC`;
}

/** Raw rows arrive as the driver types them (dates as Date or text, sums as number or bigint). */
const customerRowSchema = z.object({
  id: z.string(),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  role: z.enum(Role),
  createdAt: z.coerce.date(),
  orderCount: z.coerce.number(),
  totalSpent: z.coerce.number(),
  lastOrderAt: z.coerce.date().nullable(),
});
const countRowSchema = z.object({ total: z.coerce.number() });

function toCustomerSummary(row: z.output<typeof customerRowSchema>): CustomerSummaryDTO {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    lastOrderAt: row.lastOrderAt?.toISOString() ?? null,
  };
}

/** One page of the customer list, searched, filtered and sorted in the database. */
export async function listAdminCustomers(query: CustomerListQuery): Promise<AdminListResult<CustomerSummaryDTO>> {
  await beginRead();
  const conditions = customerConditions(query);
  const where = conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}` : Prisma.empty;
  const from = Prisma.sql`FROM "User" u LEFT JOIN (${ORDER_TOTALS}) t ON t."userId" = u."id" ${where}`;

  const [countRow] = await db.$queryRaw<unknown[]>(Prisma.sql`SELECT COUNT(*) AS "total" ${from}`);
  const total = countRowSchema.parse(countRow).total;
  const window = pageWindow(total, query.page, query.perPage);
  const rows =
    total === 0
      ? []
      : await db.$queryRaw<unknown[]>(Prisma.sql`
          SELECT u."id", u."email", u."firstName", u."lastName", u."role", u."createdAt",
                 COALESCE(t."orderCount", 0) AS "orderCount",
                 COALESCE(t."totalSpent", 0) AS "totalSpent",
                 t."lastOrderAt" AS "lastOrderAt"
          ${from}
          ${customerOrderBy(query)}
          LIMIT ${window.take} OFFSET ${window.skip}`);

  return {
    items: rows.map((row) => toCustomerSummary(customerRowSchema.parse(row))),
    total,
    page: window.page,
    pageCount: window.pageCount,
    perPage: window.take,
  };
}

// ───────────────────────────── Sheet ─────────────────────────────

export interface AdminCustomerProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  /** Opted in to the monthly letter at sign-up or in the account settings. */
  marketingOptIn: boolean;
  /** ISO 8601. */
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminCustomerFigures {
  /** Every order placed, whatever became of it. */
  orderCount: number;
  /** Orders that count as spend (SPEND_STATUSES). */
  paidOrderCount: number;
  /** Cents. */
  totalSpent: number;
  /** Spend over the orders that count, rounded to the cent; null before the first. */
  averageOrder: number | null;
  lastOrderAt: string | null;
}

export interface AdminCustomerOrder {
  id: string;
  number: string;
  status: OrderStatus;
  placedAt: string;
  /** Cents, in the order's currency. */
  grandTotal: number;
  currency: string;
}

export interface AdminCustomerReview {
  id: string;
  rating: number;
  title: string;
  status: ReviewStatus;
  createdAt: string;
  product: { id: string; name: string };
}

/** A signed-in device. Only facts about it: the token never leaves the database, nor does its hash. */
export interface AdminCustomerSession {
  id: string;
  /** When the device signed in. */
  createdAt: string;
  /** Last renewal: sessions are renewed at most once a day while the device uses the store. */
  lastSeenAt: string;
  expiresAt: string;
  userAgent: string | null;
}

/** The latest records of one kind, and how many there are in all. */
export interface AdminCustomerRecords<TItem> {
  items: TItem[];
  total: number;
}

export interface AdminCustomerDetail {
  profile: AdminCustomerProfile;
  figures: AdminCustomerFigures;
  orders: AdminCustomerRecords<AdminCustomerOrder>;
  addresses: AddressDTO[];
  reviews: AdminCustomerRecords<AdminCustomerReview>;
  /** Unexpired sessions, the most recently used first. */
  sessions: AdminCustomerRecords<AdminCustomerSession>;
}

const profileSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  role: true,
  marketingOptIn: true,
  createdAt: true,
  lastLoginAt: true,
} satisfies Prisma.UserSelect;

/** The customer's orders grouped by status: counts, totals and the latest placing, per status. */
type StatusGroups = Awaited<ReturnType<typeof readCustomerRecords>>[0];

function toFigures(groups: StatusGroups): AdminCustomerFigures {
  const spendGroups = groups.filter((group) => SPEND_STATUSES.includes(group.status));
  const orderCount = groups.reduce((sum, group) => sum + group._count._all, 0);
  const paidOrderCount = spendGroups.reduce((sum, group) => sum + group._count._all, 0);
  const totalSpent = spendGroups.reduce((sum, group) => sum + (group._sum.grandTotal ?? 0), 0);
  const lastOrderTime = Math.max(0, ...groups.map((group) => group._max.placedAt?.getTime() ?? 0));
  return {
    orderCount,
    paidOrderCount,
    totalSpent,
    averageOrder: paidOrderCount > 0 ? Math.round(totalSpent / paidOrderCount) : null,
    lastOrderAt: lastOrderTime > 0 ? new Date(lastOrderTime).toISOString() : null,
  };
}

async function readCustomerRecords(userId: string, now: Date) {
  const activeSessions = { userId, expiresAt: { gt: now } } satisfies Prisma.SessionWhereInput;
  return Promise.all([
    db.order.groupBy({
      by: ["status"],
      where: { userId },
      _count: { _all: true },
      _sum: { grandTotal: true },
      _max: { placedAt: true },
    }),
    db.order.findMany({
      where: { userId },
      orderBy: [{ placedAt: "desc" }, { id: "desc" }],
      take: CUSTOMER_SHEET_LIMITS.orders,
      select: { id: true, number: true, status: true, placedAt: true, grandTotal: true, currency: true },
    }),
    db.address.findMany({ where: { userId }, orderBy: addressOrderBy, select: addressSelect }),
    db.review.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: CUSTOMER_SHEET_LIMITS.reviews,
      select: { id: true, rating: true, title: true, status: true, createdAt: true, product: { select: { id: true, name: true } } },
    }),
    db.review.count({ where: { userId } }),
    db.session.findMany({
      where: activeSessions,
      orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }],
      take: CUSTOMER_SHEET_LIMITS.sessions,
      select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, userAgent: true },
    }),
    db.session.count({ where: activeSessions }),
  ]);
}

/** Everything the customer sheet shows about one account, or null when there is no such account. */
export async function getAdminCustomer(userId: string): Promise<AdminCustomerDetail | null> {
  await beginRead();
  const profile = await db.user.findUnique({ where: { id: userId }, select: profileSelect });
  if (!profile) return null;

  const [statusGroups, orders, addresses, reviews, reviewTotal, sessions, sessionTotal] = await readCustomerRecords(
    userId,
    new Date(),
  );
  const figures = toFigures(statusGroups);
  return {
    profile: {
      ...profile,
      createdAt: profile.createdAt.toISOString(),
      lastLoginAt: profile.lastLoginAt?.toISOString() ?? null,
    },
    figures,
    orders: {
      items: orders.map((order) => ({ ...order, placedAt: order.placedAt.toISOString() })),
      total: figures.orderCount,
    },
    addresses,
    reviews: {
      items: reviews.map((review) => ({ ...review, createdAt: review.createdAt.toISOString() })),
      total: reviewTotal,
    },
    sessions: {
      items: sessions.map((session) => ({
        ...session,
        createdAt: session.createdAt.toISOString(),
        lastSeenAt: session.lastSeenAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
      })),
      total: sessionTotal,
    },
  };
}

// ───────────────────────────── Sign-out ─────────────────────────────

export const SIGN_OUT_SELF_MESSAGE =
  "This is your own account. Sign out from the account menu instead, so this page does not end your session.";

const DEVICE_NOUN: CountNoun = { one: "device", other: "devices" };

/**
 * End every session of a customer (and so every device they are signed in on). Their account, cart,
 * orders and addresses stay as they are; they sign in again with their password. An admin cannot
 * end their own sessions this way. The caller expires the customer's cached session read.
 */
export async function signOutCustomerEverywhere(userId: string): Promise<ActionResult<{ signedOut: number }>> {
  const admin = await requireAdmin();
  if (admin.id === userId) return fail("FORBIDDEN", SIGN_OUT_SELF_MESSAGE);

  const customer = await db.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true } });
  if (!customer) return fail("NOT_FOUND", "This customer no longer exists.");

  // Expired rows go too, but only the live sessions are devices that were signed in, as the sheet lists them.
  const [signedOut] = await db.$transaction([
    db.session.count({ where: { userId, expiresAt: { gt: new Date() } } }),
    db.session.deleteMany({ where: { userId } }),
  ]);
  const name = `${customer.firstName} ${customer.lastName}`;
  const message =
    signedOut === 0
      ? `${name} was not signed in anywhere.`
      : `${name} is signed out of ${formatCountNoun(signedOut, DEVICE_NOUN)}.`;
  return ok({ signedOut }, message);
}
