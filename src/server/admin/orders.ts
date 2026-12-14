import "server-only";

import { io } from "next/cache";

import { pageWindow, type AdminListResult, type SortDirection } from "@/components/admin/kit/list-query";
import { can, forbiddenMessage, orderIntentRequirement, phraseList, type Permission } from "@/domain/access";
import type { OrderState } from "@/domain/orders";
import type { Prisma } from "@/generated/prisma/client";
import { PaymentProvider, PaymentStatus, type FulfillmentStatus, type OrderStatus } from "@/generated/prisma/enums";
import { authorize, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDefined } from "@/lib/utils";
import {
  checkOrderAction,
  isConfirmedOrderIntent,
  MONEY_INTENTS,
  ORDER_ACTION_INTENTS,
  ORDER_REASON_LABELS,
  orderIdSchema,
  type OrderActionContext,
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
import type { AccessRequirement, PermissionRequirement, StaffAccess, StaffSession } from "@/types/access";
import { fail, ok, type ActionResult } from "@/types/action";
import type { OrderDetailDTO, OrderEventDTO, PaymentDTO } from "@/types/order";

/**
 * The admin's orders: the list (search, filters, sorts and pages, all in the database), the order
 * sheet, and the changes staff make there. Every function checks the staff member's permission
 * itself (docs/CONVENTIONS.md section 6): reading needs orders.view, and each step needs the key for
 * what it does to the order and to the money, checked against the order as it is when the step is
 * taken. Status changes go through `applyOrderTransition`, the one place an order's state changes;
 * the callers expire the caches it names.
 */

/** Any of the keys that take a step on an order: the door to `changeAdminOrder`, which checks the exact one. */
export const ORDER_STEP_REQUIREMENT = {
  anyOf: ["orders.fulfil", "orders.mark_paid", "orders.cancel", "orders.refund"],
} as const satisfies PermissionRequirement;

/** A read's first lines: the staff member, refused as not found without `requirement`, then request time. */
async function beginRead(requirement: AccessRequirement): Promise<StaffSession> {
  const staff = await requirePermission(requirement);
  await io();
  return staff;
}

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
  await beginRead("orders.view");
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

/**
 * What the sheet lets the signed-in staff member do besides reading it, decided here from their
 * access, so components receive these values and never the access itself.
 */
export interface AdminOrderSheetAllowed {
  /** The internal note form: orders.note. */
  addNote: boolean;
  /** A line's name opens the product in the admin: products.view. */
  openProducts: boolean;
  /**
   * Where the account behind the order opens: its customer sheet (customers.view), the staff
   * account's sheet in Users (users.view: staff are not customers), or nowhere.
   */
  openAccount: "customer" | "staff" | null;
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
  /** The steps the order can take now that the signed-in staff member's role may take. */
  actions: OrderActionIntent[];
  /** One line for the steps the order could take that the role may not (they are not shown); null when none. */
  withheldStepsNote: string | null;
  /** What else the signed-in staff member may do from the sheet. */
  allowed: AdminOrderSheetAllowed;
  /** The latest payment went through a real provider: a refund made in its dashboard can be recorded. */
  canSettleExternally: boolean;
  /** Carriers used before, most used first, while the order can still ship and the role may ship it. */
  carriers: string[];
}

/** What the order detail of the storefront leaves out: actors, accounts, product links, provider facts. */
const sheetExtrasSelect = {
  user: {
    select: { id: true, firstName: true, lastName: true, email: true, staffMembership: { select: { userId: true } } },
  },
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

/** A step the order can take now, with the permission it needs for what it does to the money now. */
interface OfferedStep {
  intent: OrderActionIntent;
  requirement: PermissionRequirement;
}

/** The steps the order can take now, in the sheet's order (as `availableOrderActions` lists them). */
function offeredSteps(state: OrderState, context: OrderActionContext): OfferedStep[] {
  const now = new Date();
  return ORDER_ACTION_INTENTS.flatMap((intent) => {
    const check = checkOrderAction(state, intent, now, context);
    return check.ok ? [{ intent, requirement: orderIntentRequirement(intent, check.paymentEffect) }] : [];
  });
}

/** The keys of `requirement` the access does not hold. */
function lackingKeys(access: StaffAccess, requirement: PermissionRequirement): Permission[] {
  if (typeof requirement === "string") return access.permissions.includes(requirement) ? [] : [requirement];
  const keys = "allOf" in requirement ? requirement.allOf : requirement.anyOf;
  return keys.filter((key) => !access.permissions.includes(key));
}

/**
 * The line that stands for the steps held back: "Your role, Support, can't move orders through
 * fulfilment, so those steps are not shown." It names what is missing, never a raw key, so the
 * reader knows what to ask for.
 */
function withheldStepsNote(access: StaffAccess, withheld: readonly OfferedStep[]): string | null {
  if (withheld.length === 0) return null;
  const lacking = [...new Set(withheld.flatMap((step) => lackingKeys(access, step.requirement)))];
  const which = withheld.length === 1 ? "that step is" : "those steps are";
  return `Your role, ${access.roleName}, can't ${phraseList(lacking, "or")}, so ${which} not shown.`;
}

type AccountSheet = AdminOrderSheetAllowed["openAccount"];

/** Customers open in Customers; a staff account is not listed there, so it opens in Users. */
function accountSheetFor(access: StaffAccess, user: { staffMembership: object | null } | null): AccountSheet {
  if (!user) return null;
  if (user.staffMembership) return can(access, "users.view") ? "staff" : null;
  return can(access, "customers.view") ? "customer" : null;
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
  const { access } = await beginRead("orders.view");
  if (!orderIdSchema.safeParse(orderId).success) return null;
  const [order, extras] = await Promise.all([
    loadOrderDetail(orderId, "staff"),
    db.order.findUnique({ where: { id: orderId }, select: sheetExtrasSelect }),
  ]);
  if (!order || !extras) return null;

  const latestPayment = extras.payments[0];
  // A step shows only to a role that may take it on the order as it is now: cancelling a paid order
  // gives the money back, so that button needs orders.refund as well as orders.cancel.
  const offered = offeredSteps(orderStateOf(order), { hasOpenProviderAttempt: hasOpenProviderAttempt(latestPayment) });
  const isAllowed = (step: OfferedStep) => can(access, step.requirement);
  const actions = offered.filter(isAllowed).map((step) => step.intent);
  const withheld = offered.filter((step) => !isAllowed(step));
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
    withheldStepsNote: withheldStepsNote(access, withheld),
    allowed: {
      addNote: can(access, "orders.note"),
      openProducts: can(access, "products.view"),
      openAccount: accountSheetFor(access, extras.user),
    },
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
 * Take one step on an order as the signed-in staff member, if the order is still in the statuses
 * the sheet showed (`input.expected`), allows the step as it is now (`checkOrderAction`), and the
 * role holds what the step needs for what it does now (`orderIntentRequirement`: cancelling a paid
 * order refunds it, so it needs orders.refund too). A refusal says why, in the state machine's words
 * when it is about the step and in the role's when it is about the permission. Cancelling and
 * refunding move the money through the provider first, unless staff confirmed it was already done in
 * the provider's dashboard (`settledAs`), and only for the effect the order needs: a tick given for a
 * void is never recorded as a refund.
 */
export async function changeAdminOrder(input: OrderActionFields): Promise<ActionResult<AdminOrderChange>> {
  const auth = await authorize(ORDER_STEP_REQUIREMENT);
  if (!auth.ok) return auth;
  const { user: actor, access } = auth.data;
  await io();
  const current = await db.order.findUnique({ where: { id: input.orderId }, select: orderStateSelect });
  if (!current) return fail("NOT_FOUND", ORDER_MISSING_MESSAGE);
  if (!isInStatuses(current, input.expected)) return fail("CONFLICT", movedOnMessage(current.number));
  const check = checkOrderAction(current, input.intent, new Date(), {
    hasOpenProviderAttempt: hasOpenProviderAttempt(current.payments[0]),
  });
  if (!check.ok) return fail("CONFLICT", check.message);
  // Decided on the money this step moves now, before anything is written or sent to the provider.
  const requirement = orderIntentRequirement(input.intent, check.paymentEffect);
  if (!can(access, requirement)) return fail("FORBIDDEN", forbiddenMessage(access, requirement));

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
    actorId: actor.id,
    isPaymentSettledExternally: settledAs !== null,
  });
  if (!result.ok) return result;

  const { order, restockedProductSlugs } = result.data;
  const stepMessage = STEP_MESSAGES[input.intent](order.number);
  const message = isMoneyStep ? `${stepMessage} ${moneyNote(order, settledAs)}` : stepMessage;
  return ok({ restockedProductSlugs }, message);
}

/** Add an internal note to the order's timeline as the signed-in staff member (orders.note). */
export async function addAdminOrderNote(input: OrderNoteFields): Promise<ActionResult> {
  const auth = await authorize("orders.note");
  if (!auth.ok) return auth;
  await io();
  const result = await applyOrderTransition({ orderId: input.orderId, note: input.note, actorId: auth.data.user.id });
  if (!result.ok) return result;
  return ok(undefined, "Note added to the timeline.");
}
