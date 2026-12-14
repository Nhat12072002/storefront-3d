import "server-only";

import { io } from "next/cache";

import { pageWindow, type AdminListResult } from "@/components/admin/kit/list-query";
import { STORE } from "@/config/store";
import { normalizeOrderNumber } from "@/domain/orders";
import type { Prisma } from "@/generated/prisma/client";
import { ContactStatus, type OrderStatus } from "@/generated/prisma/enums";
import { authorize, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  firstIssueMessage,
  messageIdSchema,
  messageStatusChangeSchema,
  type MessageListQuery,
  type MessageStatusChange,
} from "@/lib/validation/admin/engagement";
import type { ContactTopic } from "@/lib/validation/engagement";
import { textContains } from "@/server/db/dialect";
import { fail, ok, type ActionResult } from "@/types/action";

/** What the inbox shows without a status filter: everything still in play, never the archive. */
const INBOX_STATUSES: readonly ContactStatus[] = [ContactStatus.NEW, ContactStatus.READ];

/** One message in the inbox. */
export interface AdminMessageRow {
  id: string;
  name: string;
  email: string;
  /** A CONTACT_TOPICS value; older rows may hold a topic the form no longer offers. */
  topic: ContactTopic | string;
  orderNumber: string | null;
  message: string;
  status: ContactStatus;
  /** ISO 8601. */
  createdAt: string;
}

/** The order a message names, when the number matches one. */
export interface AdminMessageOrder {
  id: string;
  number: string;
  status: OrderStatus;
  /**
   * The email typed in the contact form is the order's email. Not proof that the sender placed the
   * order: the form is public and never verifies the address.
   */
  isSameEmail: boolean;
}

export interface AdminMessageDetail extends AdminMessageRow {
  /** Null when the message names no order, or a number that matches none. */
  order: AdminMessageOrder | null;
}

const messageSelect = {
  id: true,
  name: true,
  email: true,
  topic: true,
  orderNumber: true,
  message: true,
  status: true,
  createdAt: true,
} satisfies Prisma.ContactMessageSelect;

type MessageRecord = Prisma.ContactMessageGetPayload<{ select: typeof messageSelect }>;

function toAdminMessageRow(row: MessageRecord): AdminMessageRow {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    topic: row.topic,
    orderNumber: row.orderNumber,
    message: row.message,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The search ignores letter case on every database (textContains): "sot-gb" finds "SOT-GBTZZ7". */
function messageWhere({ q, filters }: MessageListQuery): Prisma.ContactMessageWhereInput {
  return {
    status: filters.status ?? { in: [...INBOX_STATUSES] },
    topic: filters.topic,
    ...(q
      ? {
          OR: [
            { name: textContains(q) },
            { email: textContains(q) },
            { orderNumber: textContains(q) },
            { message: textContains(q) },
          ],
        }
      : {}),
  };
}

/** One page of the inbox, newest first by default. Request-time data: render it under <Suspense>. */
export async function listAdminMessages(query: MessageListQuery): Promise<AdminListResult<AdminMessageRow>> {
  await requirePermission("messages.view");
  await io();
  const where = messageWhere(query);
  const total = await db.contactMessage.count({ where });
  const window = pageWindow(total, query.page, query.perPage);
  const rows = await db.contactMessage.findMany({
    where,
    orderBy: [{ createdAt: query.dir }, { id: query.dir }],
    skip: window.skip,
    take: window.take,
    select: messageSelect,
  });
  return {
    items: rows.map(toAdminMessageRow),
    total,
    page: window.page,
    pageCount: window.pageCount,
    perPage: query.perPage,
  };
}

/** Messages nobody has opened yet: the same count the navigation prints. */
export async function countNewMessages(): Promise<number> {
  await requirePermission("messages.view");
  await io();
  return db.contactMessage.count({ where: { status: ContactStatus.NEW } });
}

/**
 * The order a message names. The contact form stores the number as typed (uppercased); a sender who
 * left out the "SOT-" prefix still finds the order.
 */
async function findNamedOrder(orderNumber: string, senderEmail: string): Promise<AdminMessageOrder | null> {
  const number = normalizeOrderNumber(orderNumber);
  const prefix = `${STORE.orderNumberPrefix}-`;
  const candidates = number.startsWith(prefix) ? [number] : [number, `${prefix}${number}`];
  const order = await db.order.findFirst({
    where: { number: { in: candidates } },
    select: { id: true, number: true, status: true, email: true },
  });
  if (!order) return null;
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    isSameEmail: order.email === senderEmail.trim().toLowerCase(),
  };
}

/**
 * One message with the order it names. Reading it changes nothing: the page marks it read through a
 * Server Action once it has rendered in the browser (MarkReadOnView), never on the GET, and only for
 * someone with `messages.manage`. A role that may only read messages leaves a new one new.
 */
export async function getAdminMessage(messageId: string): Promise<AdminMessageDetail | null> {
  await requirePermission("messages.view");
  const parsed = messageIdSchema.safeParse(messageId);
  if (!parsed.success) return null;
  await io();
  const row = await db.contactMessage.findUnique({ where: { id: parsed.data }, select: messageSelect });
  if (!row) return null;
  const order = row.orderNumber ? await findNamedOrder(row.orderNumber, row.email) : null;
  return { ...toAdminMessageRow(row), order };
}

export interface MessageStatusResult {
  status: ContactStatus;
  /** False when the message already had this status: nothing was written. */
  changed: boolean;
}

const MESSAGE_NOT_FOUND_MESSAGE = "This message no longer exists.";

const MESSAGE_STATUS_MESSAGES: Readonly<Record<ContactStatus, string>> = {
  NEW: "Marked as unread.",
  READ: "Marked as read.",
  ARCHIVED: "Message archived.",
};
const MESSAGE_RESTORED_MESSAGE = "Message restored to the inbox.";

/** What a change did: leaving the archive is a restore, whatever status it returns to. */
function messageStatusMessage(previous: ContactStatus, status: ContactStatus): string {
  const isRestore = previous === ContactStatus.ARCHIVED && status !== ContactStatus.ARCHIVED;
  return isRestore ? MESSAGE_RESTORED_MESSAGE : MESSAGE_STATUS_MESSAGES[status];
}

/** Mark a message read or unread, archive it or restore it. Any status can follow any other. */
export async function setMessageStatus(input: MessageStatusChange): Promise<ActionResult<MessageStatusResult>> {
  const auth = await authorize("messages.manage");
  if (!auth.ok) return auth;
  const parsed = messageStatusChangeSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", firstIssueMessage(parsed.error));
  const { messageId, status } = parsed.data;

  // A write path: keep it out of any prerender, like every uncached read (docs/CONVENTIONS.md section 4).
  await io();
  const message = await db.contactMessage.findUnique({ where: { id: messageId }, select: { status: true } });
  if (!message) return fail("NOT_FOUND", MESSAGE_NOT_FOUND_MESSAGE);
  if (message.status === status) return ok({ status, changed: false }, MESSAGE_STATUS_MESSAGES[status]);

  await db.contactMessage.update({ where: { id: messageId }, data: { status } });
  return ok({ status, changed: true }, messageStatusMessage(message.status, status));
}

/**
 * Opening a message marks it read, but only from NEW: one conditional write, so it can never undo an
 * archive or race an admin's own "Mark as unread" into the wrong state.
 */
export async function markMessageRead(messageId: string): Promise<ActionResult<{ changed: boolean }>> {
  const auth = await authorize("messages.manage");
  if (!auth.ok) return auth;
  const parsed = messageIdSchema.safeParse(messageId);
  if (!parsed.success) return fail("VALIDATION", firstIssueMessage(parsed.error));

  await io();
  const { count } = await db.contactMessage.updateMany({
    where: { id: parsed.data, status: ContactStatus.NEW },
    data: { status: ContactStatus.READ },
  });
  if (count > 0) return ok({ changed: true });
  const exists = await db.contactMessage.count({ where: { id: parsed.data } });
  return exists > 0 ? ok({ changed: false }) : fail("NOT_FOUND", MESSAGE_NOT_FOUND_MESSAGE);
}
