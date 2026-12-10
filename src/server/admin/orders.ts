import "server-only";

import { io } from "next/cache";

import { pageWindow, type AdminListResult, type SortDirection } from "@/components/admin/kit/list-query";
import type { OrderState } from "@/domain/orders";
import type { Prisma } from "@/generated/prisma/client";
import { PaymentProvider, PaymentStatus, type FulfillmentStatus, type OrderStatus } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDefined } from "@/lib/utils";
import {
  availableOrderActions,
  checkOrderAction,
  isConfirmedOrderIntent,
  MONEY_INTENTS,
  ORDER_REASON_LABELS,
  orderIdSchema,
  type OrderActionFields,
  type OrderActionIntent,
  type OrderListQuery,
  type OrderNoteFields,
  type OrderSort,
  type OrderStatuses,
  type SettledPaymentEffect,
} from "@/lib/validation/admin/orders";
import { jsonTextContains, textContains } from "@/server/db/dialect";
import { applyOrderTransition, loadOrderDetail, NOTE_EVENT_TYPE } from "@/server/orders";
import { parseAddressSnapshot } from "@/server/orders/mappers";
import { fail, ok, type ActionResult } from "@/types/action";
import type { OrderDetailDTO, OrderEventDTO, PaymentDTO } from "@/types/order";

/**
 * The admin's orders: the list (search, filters, sorts and pages, all in the database), the order
 * sheet, and the changes staff make there. Every function checks the admin itself. Status changes
 * go through `applyOrderTransition`, the one place an order's state changes; the callers expire the
 * caches it names.
 */

/** One row of the order list. */
export interface AdminOrderRow {
  id: string;
  number: string;
  /** ISO-8601. */
  placedAt: string;
  /** The name on the shipping address. */
  customerName: string;
  email: string;
  /** Units across all lines. */
  itemCount: number;
  /** Cut-out of the first line. */
  thumbnailUrl: string | null;
  grandTotal: number;
  currency: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
}

const orderRowSelect = {
  id: true,
  number: true,
  email: true,
  status: true,
  paymentStatus: true,
  fulfillmentStatus: true,
  grandTotal: true,
  currency: true,
  placedAt: true,
  shippingAddress: true,
  items: { orderBy: { id: "asc" }, select: { quantity: true, imageUrl: true } },
} satisfies Prisma.OrderSelect;

type OrderRowRecord = Prisma.OrderGetPayload<{ select: typeof orderRowSelect }>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Words of a search past this are ignored, so one query stays small. */
const MAX_SEARCH_WORDS = 4;

const LIST_ORDER: Readonly<Record<OrderSort, (dir: SortDirection) => Prisma.OrderOrderByWithRelationInput[]>> = {
  placed: (dir) => [{ placedAt: dir }, { id: dir }],
  total: (dir) => [{ grandTotal: dir }, { placedAt: "desc" }, { id: "desc" }],
  number: (dir) => [{ number: dir }],
};

/**
 * Every word must match the number, the email, or a name: the shipping address's or the account's.
 * Numbers are stored upper case and emails lower case, so the word is cased to match; names are
 * matched in any letter case (textContains, jsonTextContains).
 */
function searchConditions(q: string): Prisma.OrderWhereInput[] {
  const words = q.split(" ").filter(Boolean).slice(0, MAX_SEARCH_WORDS);
  return words.map((word) => ({
    OR: [
      { number: { contains: word.toUpperCase() } },
      { email: { contains: word.toLowerCase() } },
      { shippingAddress: jsonTextContains("firstName", word) },
      { shippingAddress: jsonTextContains("lastName", word) },
      { user: { is: { OR: [{ firstName: textContains(word) }, { lastName: textContains(word) }] } } },
    ],
  }));
}

function listWhere(query: OrderListQuery, now: Date): Prisma.OrderWhereInput {
  const { status, payment, fulfilment, placed } = query.filters;
  return {
    status,
    paymentStatus: payment,
    fulfillmentStatus: fulfilment,
    placedAt: placed ? { gte: new Date(now.getTime() - Number(placed) * DAY_MS) } : undefined,
    AND: searchConditions(query.q),
  };
}

function toOrderRow(row: OrderRowRecord): AdminOrderRow {
  const address = parseAddressSnapshot(row.shippingAddress);
  return {
    id: row.id,
    number: row.number,
    placedAt: row.placedAt.toISOString(),
    customerName: `${address.firstName} ${address.lastName}`.trim(),
    email: row.email,
    itemCount: row.items.reduce((count, item) => count + item.quantity, 0),
    thumbnailUrl: row.items[0]?.imageUrl ?? null,
    grandTotal: row.grandTotal,
    currency: row.currency,
    status: row.status,
    paymentStatus: row.paymentStatus,
    fulfillmentStatus: row.fulfillmentStatus,
  };
}

/** One page of the order list for `query` (ORDER_LIST.parse); a page past the end serves the last. */
export async function listAdminOrders(query: OrderListQuery): Promise<AdminListResult<AdminOrderRow>> {
  await requireAdmin();
  await io();
  const where = listWhere(query, new Date());
  const total = await db.order.count({ where });
  const window = pageWindow(total, query.page, query.perPage);
  const rows =
    total === 0
      ? []
      : await db.order.findMany({
          where,
          orderBy: LIST_ORDER[query.sort](query.dir),
          skip: window.skip,
          take: window.take,
          select: orderRowSelect,
        });
  return { items: rows.map(toOrderRow), total, page: window.page, pageCount: window.pageCount, perPage: query.perPage };
}

export interface AdminOrderEvent extends OrderEventDTO {
  /** The administrator who made the change; null for the customer, the checkout and the provider. */
  actorName: string | null;
  /** An internal note: staff see it, the customer never does. */
  isNote: boolean;
}

export interface AdminOrderPayment extends PaymentDTO {
  failureReason: string | null;
}

export interface AdminOrderAccount {
  id: string;
  name: string;
  email: string;
}

/** Everything an order sheet shows and offers. */
export interface AdminOrderSheet {
  /** The order as staff see it: notes included. */
  order: OrderDetailDTO;
  /** The account the order was placed from, while it exists; null for a guest. */
  account: AdminOrderAccount | null;
  /** The timeline, newest first. */
  events: AdminOrderEvent[];
  /** Payment attempts, newest first: the first is the one that counts. */
  payments: AdminOrderPayment[];
  /** Admin product id by order line id, for the lines whose product still exists. */
  productIds: Readonly<Record<string, string>>;
  /** The steps the order can take now. */
  actions: OrderActionIntent[];
  /** The latest payment went through a real provider: a refund made in its dashboard can be recorded. */
  canSettleExternally: boolean;
  /** Carriers used before, most used first, while the order can still ship. */
  carriers: string[];
}

/** What the order detail of the storefront leaves out: actors, accounts, product links, provider facts. */
const sheetExtrasSelect = {
  user: { select: { id: true, firstName: true, lastName: true, email: true } },
  items: { select: { id: true, variant: { select: { productId: true } } } },
  events: { where: { actorId: { not: null } }, select: { id: true, actorId: true } },
  payments: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, provider: true, providerRef: true, status: true, failureReason: true },
  },
} satisfies Prisma.OrderSelect;

const CARRIER_SUGGESTION_LIMIT = 8;

interface PaymentAttempt {
  provider: PaymentProvider;
  providerRef: string | null;
  status: PaymentStatus;
}

/**
 * The latest payment is a provider's attempt still waiting for its outcome: an open Stripe payment
 * page, which the customer can pay at any moment. Demo payments never wait.
 */
function hasOpenProviderAttempt(latest: PaymentAttempt | undefined): boolean {
  return (
    latest !== undefined &&
    latest.providerRef !== null &&
    latest.provider !== PaymentProvider.DEMO &&
    latest.status === PaymentStatus.PENDING
  );
}

async function loadCarrierSuggestions(): Promise<string[]> {
  const groups = await db.order.groupBy({
    by: ["carrier"],
    where: { carrier: { not: null } },
    _count: { carrier: true },
    orderBy: { _count: { carrier: "desc" } },
    take: CARRIER_SUGGESTION_LIMIT,
  });
  return groups.map((group) => group.carrier).filter(isDefined);
}

function fullName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`.trim();
}

function toDate(iso: string | null): Date | null {
  return iso ? new Date(iso) : null;
}

function orderStateOf(order: OrderDetailDTO): OrderState {
  return {
    status: order.status,
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    paidAt: toDate(order.paidAt),
    shippedAt: toDate(order.shippedAt),
    deliveredAt: toDate(order.deliveredAt),
    cancelledAt: toDate(order.cancelledAt),
  };
}

/** One order for its sheet, or null when the id names none. Request-time: render under <Suspense>. */
export async function getAdminOrderSheet(orderId: string): Promise<AdminOrderSheet | null> {
  await requireAdmin();
  await io();
  if (!orderIdSchema.safeParse(orderId).success) return null;
  const [order, extras] = await Promise.all([
    loadOrderDetail(orderId, "staff"),
    db.order.findUnique({ where: { id: orderId }, select: sheetExtrasSelect }),
  ]);
  if (!order || !extras) return null;

  const latestPayment = extras.payments[0];
  const actions = availableOrderActions(orderStateOf(order), new Date(), {
    hasOpenProviderAttempt: hasOpenProviderAttempt(latestPayment),
  });
  const actorIds = [...new Set(extras.events.map((event) => event.actorId).filter(isDefined))];
  const [actors, carriers] = await Promise.all([
    db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, firstName: true, lastName: true } }),
    actions.includes("ship") ? loadCarrierSuggestions() : Promise.resolve([]),
  ]);
  const actorNames = new Map(actors.map((actor) => [actor.id, fullName(actor)]));
  const actorByEvent = new Map(extras.events.map((event) => [event.id, event.actorId ?? ""]));
  const failureByPayment = new Map(extras.payments.map((payment) => [payment.id, payment.failureReason]));

  return {
    order,
    account: extras.user ? { id: extras.user.id, name: fullName(extras.user), email: extras.user.email } : null,
    events: order.events
      .map((event) => ({
        ...event,
        actorName: actorNames.get(actorByEvent.get(event.id) ?? "") ?? null,
        isNote: event.type === NOTE_EVENT_TYPE,
      }))
      .reverse(),
    payments: order.payments
      .map((payment) => ({ ...payment, failureReason: failureByPayment.get(payment.id) ?? null }))
      .reverse(),
    productIds: Object.fromEntries(
      extras.items.flatMap((item) => (item.variant ? [[item.id, item.variant.productId] as const] : [])),
    ),
    actions,
    canSettleExternally: Boolean(latestPayment?.providerRef) && latestPayment?.provider !== PaymentProvider.DEMO,
    carriers,
  };
}

/** What a step changed that the caller expires: the products whose units went back on the shelf. */
export interface AdminOrderChange {
  restockedProductSlugs: string[];
}

const orderStateSelect = {
  id: true,
  number: true,
  status: true,
  paymentStatus: true,
  fulfillmentStatus: true,
  paidAt: true,
  shippedAt: true,
  deliveredAt: true,
  cancelledAt: true,
  payments: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: { provider: true, providerRef: true, status: true },
  },
} satisfies Prisma.OrderSelect;

const ORDER_MISSING_MESSAGE = "This order no longer exists.";

function movedOnMessage(number: string): string {
  return `${number} changed after this page was loaded, so nothing was done. Check where it stands now, then try again.`;
}

function settlementChangedMessage(number: string): string {
  return `The payment of ${number} changed after this page was loaded, so nothing was recorded. Read what the step does now, then confirm it again.`;
}

function isInStatuses(order: OrderStatuses, expected: OrderStatuses): boolean {
  return (
    order.status === expected.status &&
    order.paymentStatus === expected.paymentStatus &&
    order.fulfillmentStatus === expected.fulfillmentStatus
  );
}

const STEP_MESSAGES: Readonly<Record<OrderActionIntent, (number: string) => string>> = {
  startPacking: (number) => `${number} is being packed.`,
  markPacked: (number) => `${number} is packed and waits for the carrier.`,
  ship: (number) => `${number} is with the carrier.`,
  markInTransit: (number) => `${number} is in transit.`,
  markOutForDelivery: (number) => `${number} is out for delivery.`,
  markDelivered: (number) => `${number} is delivered.`,
  markPaid: (number) => `${number} is marked as paid.`,
  markReturned: (number) => `The return of ${number} is recorded.`,
  refund: (number) => `${number} is refunded.`,
  cancel: (number) => `${number} is cancelled.`,
};

/** The internal note a step writes from its reason, titled like the field it came from. */
function noteFor({ intent, reason }: OrderActionFields): string | null {
  if (!reason) return null;
  return isConfirmedOrderIntent(intent) ? `${ORDER_REASON_LABELS[intent]}: ${reason}` : reason;
}

/** What happened to the money, after a step that gives it back or stops it. */
function moneyNote(order: OrderDetailDTO, settledAs: SettledPaymentEffect | null): string {
  if (order.paymentStatus !== PaymentStatus.REFUNDED) return "Nothing had been charged.";
  if (order.isDemoPayment) return "It was a demo payment, so no money moved.";
  if (settledAs) return "The refund is recorded as made in the provider's dashboard.";
  return "The payment went back to the customer.";
}

/**
 * Take one step on an order as the signed-in administrator, if the order is still in the statuses
 * the sheet showed (`input.expected`) and, as it is now, allows the step (`checkOrderAction`). A
 * refusal says why, in the state machine's words when it is about the step. Cancelling and refunding
 * move the money through the provider first, unless staff confirmed it was already done in the
 * provider's dashboard (`settledAs`), and only for the effect the order needs: a tick given for a
 * void is never recorded as a refund.
 */
export async function changeAdminOrder(input: OrderActionFields): Promise<ActionResult<AdminOrderChange>> {
  const admin = await requireAdmin();
  await io();
  const current = await db.order.findUnique({ where: { id: input.orderId }, select: orderStateSelect });
  if (!current) return fail("NOT_FOUND", ORDER_MISSING_MESSAGE);
  if (!isInStatuses(current, input.expected)) return fail("CONFLICT", movedOnMessage(current.number));
  const check = checkOrderAction(current, input.intent, new Date(), {
    hasOpenProviderAttempt: hasOpenProviderAttempt(current.payments[0]),
  });
  if (!check.ok) return fail("CONFLICT", check.message);

  const isShipping = input.intent === "ship";
  const isMoneyStep = MONEY_INTENTS.has(input.intent);
  const settledAs = isMoneyStep ? input.settledAs : null;
  if (settledAs && settledAs !== check.paymentEffect) {
    return fail("CONFLICT", settlementChangedMessage(current.number));
  }
  // The statuses go along, so a change made between the read above and the write is refused too.
  const result = await applyOrderTransition({
    orderId: current.id,
    ...check.request,
    expectedState: input.expected,
    carrier: isShipping ? input.carrier : null,
    trackingNumber: isShipping ? input.trackingNumber : null,
    note: noteFor(input),
    actorId: admin.id,
    isPaymentSettledExternally: settledAs !== null,
  });
  if (!result.ok) return result;

  const { order, restockedProductSlugs } = result.data;
  const stepMessage = STEP_MESSAGES[input.intent](order.number);
  const message = isMoneyStep ? `${stepMessage} ${moneyNote(order, settledAs)}` : stepMessage;
  return ok({ restockedProductSlugs }, message);
}

/** Add an internal note to the order's timeline as the signed-in administrator. */
export async function addAdminOrderNote(input: OrderNoteFields): Promise<ActionResult> {
  const admin = await requireAdmin();
  await io();
  const result = await applyOrderTransition({ orderId: input.orderId, note: input.note, actorId: admin.id });
  if (!result.ok) return result;
  return ok(undefined, "Note added to the timeline.");
}
