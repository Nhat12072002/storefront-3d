import "server-only";

import { io } from "next/cache";

import { pageWindow, type AdminListResult } from "@/components/admin/kit/list-query";
import type { Prisma } from "@/generated/prisma/client";
import { authorize, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  firstIssueMessage,
  subscriberIdSchema,
  UNKNOWN_SOURCE_FILTER,
  type SubscriberListQuery,
} from "@/lib/validation/admin/engagement";
import { fail, ok, type ActionResult } from "@/types/action";

/** One address on the list. */
export interface AdminSubscriberRow {
  id: string;
  email: string;
  /** "footer", "home", "checkout"; null when the sign-up recorded none. */
  source: string | null;
  /** ISO 8601, null while subscribed. */
  unsubscribedAt: string | null;
  /** ISO 8601: when the address signed up. */
  createdAt: string;
}

const subscriberSelect = {
  id: true,
  email: true,
  source: true,
  unsubscribedAt: true,
  createdAt: true,
} satisfies Prisma.NewsletterSubscriberSelect;

type SubscriberRecord = Prisma.NewsletterSubscriberGetPayload<{ select: typeof subscriberSelect }>;

function toAdminSubscriberRow(row: SubscriberRecord): AdminSubscriberRow {
  return {
    id: row.id,
    email: row.email,
    source: row.source,
    unsubscribedAt: row.unsubscribedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Emails are stored lowercase, so the search is lowercased too and works on any database. */
function subscriberWhere({ q, filters }: SubscriberListQuery): Prisma.NewsletterSubscriberWhereInput {
  const where: Prisma.NewsletterSubscriberWhereInput = {};
  if (q) where.email = { contains: q.toLowerCase() };
  if (filters.status === "subscribed") where.unsubscribedAt = null;
  if (filters.status === "unsubscribed") where.unsubscribedAt = { not: null };
  if (filters.source === UNKNOWN_SOURCE_FILTER) where.source = null;
  else if (filters.source) where.source = filters.source;
  return where;
}

function subscriberOrder(query: SubscriberListQuery): Prisma.NewsletterSubscriberOrderByWithRelationInput[] {
  return [{ createdAt: query.dir }, { id: query.dir }];
}

/** One page of subscribers. Request-time data: render it under <Suspense>. */
export async function listNewsletterSubscribers(
  query: SubscriberListQuery,
): Promise<AdminListResult<AdminSubscriberRow>> {
  await requirePermission("newsletter.view");
  await io();
  const where = subscriberWhere(query);
  const total = await db.newsletterSubscriber.count({ where });
  const window = pageWindow(total, query.page, query.perPage);
  const rows = await db.newsletterSubscriber.findMany({
    where,
    orderBy: subscriberOrder(query),
    skip: window.skip,
    take: window.take,
    select: subscriberSelect,
  });
  return {
    items: rows.map(toAdminSubscriberRow),
    total,
    page: window.page,
    pageCount: window.pageCount,
    perPage: query.perPage,
  };
}

/**
 * Every subscriber matching the list's search and filters, in its order, for the CSV export. Not
 * paginated on purpose: the file is the whole list. Four short columns per row keep even a large list
 * to a few megabytes. Bulk personal data: `newsletter.export`, and the route that sends the file
 * records the export (data.exported) before it answers.
 */
export async function listNewsletterSubscribersForExport(query: SubscriberListQuery): Promise<AdminSubscriberRow[]> {
  await requirePermission("newsletter.export");
  await io();
  const rows = await db.newsletterSubscriber.findMany({
    where: subscriberWhere(query),
    orderBy: subscriberOrder(query),
    select: subscriberSelect,
  });
  return rows.map(toAdminSubscriberRow);
}

export interface NewsletterFigures {
  /** Addresses that get the newsletter (not unsubscribed). */
  subscribed: number;
  unsubscribed: number;
  /** Sign-ups in the last 30 days, whatever they did since. */
  joinedRecently: number;
  /** Sign-ups in the 30 days before that, to compare with. */
  joinedBefore: number;
  /** ISO 8601: the start of the recent window. */
  recentSince: string;
}

export const NEWSLETTER_RECENT_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The figures above the list. Four counts, read together. */
export async function getNewsletterFigures(): Promise<NewsletterFigures> {
  await requirePermission("newsletter.view");
  await io();
  const now = Date.now();
  const recentSince = new Date(now - NEWSLETTER_RECENT_DAYS * DAY_MS);
  const previousSince = new Date(now - 2 * NEWSLETTER_RECENT_DAYS * DAY_MS);
  const [subscribed, unsubscribed, joinedRecently, joinedBefore] = await Promise.all([
    db.newsletterSubscriber.count({ where: { unsubscribedAt: null } }),
    db.newsletterSubscriber.count({ where: { unsubscribedAt: { not: null } } }),
    db.newsletterSubscriber.count({ where: { createdAt: { gte: recentSince } } }),
    db.newsletterSubscriber.count({ where: { createdAt: { gte: previousSince, lt: recentSince } } }),
  ]);
  return { subscribed, unsubscribed, joinedRecently, joinedBefore, recentSince: recentSince.toISOString() };
}

const SUBSCRIBER_NOT_FOUND_MESSAGE = "This address is no longer on the list.";

/**
 * Take an address off the list for good, with its sign-up date and source. If it signs up again it
 * joins as a new subscriber.
 */
export async function removeNewsletterSubscriber(subscriberId: string): Promise<ActionResult<{ email: string }>> {
  const auth = await authorize("newsletter.manage");
  if (!auth.ok) return auth;
  const parsed = subscriberIdSchema.safeParse(subscriberId);
  if (!parsed.success) return fail("VALIDATION", firstIssueMessage(parsed.error));

  // A write path: keep it out of any prerender, like every uncached read (docs/CONVENTIONS.md section 4).
  await io();
  const subscriber = await db.newsletterSubscriber.findUnique({ where: { id: parsed.data }, select: { email: true } });
  if (!subscriber) return fail("NOT_FOUND", SUBSCRIBER_NOT_FOUND_MESSAGE);
  // deleteMany: a second admin removing the same address a moment earlier is not an error.
  await db.newsletterSubscriber.deleteMany({ where: { id: parsed.data } });
  return ok({ email: subscriber.email }, `${subscriber.email} is off the list.`);
}

// ───────────────────────────── CSV export ─────────────────────────────

const SUBSCRIBER_CSV_HEADER = ["email", "status", "source", "subscribed_at", "unsubscribed_at"] as const;

/**
 * A spreadsheet runs a cell that starts with one of these as a formula. Emails come from a public form
 * and may start with "+" or "-", so such a cell is prefixed with an apostrophe (OWASP, CSV injection).
 */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
/** RFC 4180: a field with a quote, a comma or a line break is quoted, and its quotes are doubled. */
const NEEDS_QUOTES = /[",\r\n]/;
const CSV_LINE_BREAK = "\r\n";
/** Excel reads a UTF-8 file as the system code page unless it starts with a byte order mark. */
const UTF8_BOM = "\uFEFF";

/** One CSV field: safe to open in a spreadsheet and quoted only when it has to be. */
export function toCsvField(value: string): string {
  const safe = FORMULA_TRIGGER.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** The export file: a header row, one row per subscriber, CRLF line ends, UTF-8 with a BOM. */
export function formatSubscribersCsv(rows: readonly AdminSubscriberRow[]): string {
  const lines = [
    [...SUBSCRIBER_CSV_HEADER],
    ...rows.map((row) => [
      row.email,
      row.unsubscribedAt ? "unsubscribed" : "subscribed",
      row.source ?? "",
      row.createdAt,
      row.unsubscribedAt ?? "",
    ]),
  ];
  return `${UTF8_BOM}${lines.map((cells) => cells.map(toCsvField).join(",")).join(CSV_LINE_BREAK)}${CSV_LINE_BREAK}`;
}
