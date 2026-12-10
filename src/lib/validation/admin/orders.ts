/**
 * The admin's orders area: the URL state of the order list, the steps staff can take on an order
 * sheet, and the input of the actions that take them. Pure, so the page, the service, the actions
 * and the tests decide the same way.
 *
 * A step is named by intent ("ship", "cancel"), never by the raw status the form would send: the
 * server maps it to the change the order state machine (src/domain/orders) plans, and offers only
 * the steps that plan allows for the order as it is now.
 */
import { z } from "zod";

import { defineAdminList } from "@/components/admin/kit/list-query";
import { routes } from "@/config/routes";
import { planOrderTransition, type OrderState, type PaymentEffect, type TransitionRequest } from "@/domain/orders";
import { FulfillmentStatus, OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { ORDER_NOTE_MAX_LENGTH } from "@/lib/validation/order";
import { isValidEntityId } from "@/lib/validation/review";

/** Values of the "placed within" filter, in days. */
export const PLACED_WITHIN_DAYS = ["7", "30", "90"] as const;
export type PlacedWithinDays = (typeof PLACED_WITHIN_DAYS)[number];

/** Every order, newest first. Search, filters, sorts and pages all run in the database. */
export const ORDER_LIST = defineAdminList({
  path: routes.adminOrders(),
  sorts: { placed: "desc", total: "desc", number: "asc" },
  defaultSort: "placed",
  filters: {
    status: z.enum(OrderStatus),
    payment: z.enum(PaymentStatus),
    fulfilment: z.enum(FulfillmentStatus),
    placed: z.enum(PLACED_WITHIN_DAYS),
  },
});
export type OrderListQuery = ReturnType<typeof ORDER_LIST.parse>;
export type OrderSort = OrderListQuery["sort"];

/** Longest text each field of the order sheet takes. The browser gets them as props, not this module. */
export const ORDER_FIELD_LIMITS = {
  carrier: 60,
  trackingNumber: 60,
  reason: 500,
  note: ORDER_NOTE_MAX_LENGTH,
} as const;

/** The steps of an order sheet, in the order the sheet offers them. */
export const ORDER_ACTION_INTENTS = [
  "startPacking",
  "markPacked",
  "ship",
  "markInTransit",
  "markOutForDelivery",
  "markDelivered",
  "markPaid",
  "markReturned",
  "refund",
  "cancel",
] as const;
export type OrderActionIntent = (typeof ORDER_ACTION_INTENTS)[number];

/** What each step asks of the state machine. Moving the parcel moves the order with it. */
const INTENT_REQUESTS: Readonly<Record<OrderActionIntent, TransitionRequest>> = {
  startPacking: { status: OrderStatus.PROCESSING },
  markPacked: { fulfillmentStatus: FulfillmentStatus.PACKED },
  ship: { fulfillmentStatus: FulfillmentStatus.SHIPPED },
  markInTransit: { fulfillmentStatus: FulfillmentStatus.IN_TRANSIT },
  markOutForDelivery: { fulfillmentStatus: FulfillmentStatus.OUT_FOR_DELIVERY },
  markDelivered: { fulfillmentStatus: FulfillmentStatus.DELIVERED },
  markPaid: { status: OrderStatus.PAID },
  markReturned: { fulfillmentStatus: FulfillmentStatus.RETURNED },
  refund: { status: OrderStatus.REFUNDED },
  cancel: { status: OrderStatus.CANCELLED },
};

/** Steps that give money back or stop a payment: the only ones that may skip the provider's call. */
export const MONEY_INTENTS: ReadonlySet<OrderActionIntent> = new Set(["refund", "cancel"]);

/**
 * What staff can confirm was already done in the provider's dashboard: the attempt voided, or the
 * money refunded. The sheet sends the one its wording named, so a tick given for "voided" is never
 * recorded as a refund once the order has been paid meanwhile.
 */
export const SETTLED_PAYMENT_EFFECTS = ["void", "refund"] as const satisfies readonly PaymentEffect[];
export type SettledPaymentEffect = (typeof SETTLED_PAYMENT_EFFECTS)[number];

/** Steps that ask first, in a confirmation with a reason: they cannot be undone, or they move money. */
export const CONFIRMED_ORDER_INTENTS = [
  "markPaid",
  "markReturned",
  "refund",
  "cancel",
] as const satisfies readonly OrderActionIntent[];
export type ConfirmedOrderIntent = (typeof CONFIRMED_ORDER_INTENTS)[number];

export function isConfirmedOrderIntent(intent: OrderActionIntent): intent is ConfirmedOrderIntent {
  return (CONFIRMED_ORDER_INTENTS as readonly OrderActionIntent[]).includes(intent);
}

/**
 * The reason a confirmed step takes, by name: the label of its field on the sheet, and the start of
 * the internal note the step writes, so the timeline reads on its own.
 */
export const ORDER_REASON_LABELS: Readonly<Record<ConfirmedOrderIntent, string>> = {
  markPaid: "How it was paid",
  markReturned: "Reason for the return",
  refund: "Reason for the refund",
  cancel: "Reason for cancelling",
};

/** Steps that cannot go without a reason, and what the empty field says. The others take one if given. */
export const REQUIRED_REASON_MESSAGES: Readonly<Partial<Record<ConfirmedOrderIntent, string>>> = {
  refund: "Say why the order is refunded",
  cancel: "Say why the order is cancelled",
};

const NOTHING_SHIPPED_MESSAGE = "Nothing has shipped yet: cancel the order instead, which also refunds the payment.";
const NO_CHANGE_MESSAGE = "This order is already there, so nothing changed.";
const OPEN_ATTEMPT_MESSAGE =
  "The customer can still pay this order on the payment provider's page, so it cannot be marked as paid by hand. " +
  "The payment is recorded as soon as the provider reports it.";

/** What decides a step beyond the order's statuses. */
export interface OrderActionContext {
  /**
   * The latest payment is a provider's attempt still waiting for its outcome (an open Stripe payment
   * page): the customer can pay there at any moment, so marking the order as paid by hand could
   * charge them twice, and that charge would never reach the sheet.
   */
  hasOpenProviderAttempt: boolean;
}

export type OrderActionCheck =
  | { ok: true; request: TransitionRequest; paymentEffect: PaymentEffect }
  | { ok: false; message: string };

/**
 * Whether `intent` is a step the order can take now, with the change it asks for and what it does
 * to the money. A refusal carries the state machine's own words. While nothing has shipped,
 * cancelling is the one way to give the money back (it also frees the coupon), so the refund step
 * waits until the parcel has left.
 */
export function checkOrderAction(
  state: OrderState,
  intent: OrderActionIntent,
  now: Date,
  context: OrderActionContext,
): OrderActionCheck {
  if (intent === "refund" && checkOrderAction(state, "cancel", now, context).ok) {
    return { ok: false, message: NOTHING_SHIPPED_MESSAGE };
  }
  if (intent === "markPaid" && context.hasOpenProviderAttempt) return { ok: false, message: OPEN_ATTEMPT_MESSAGE };
  const request = INTENT_REQUESTS[intent];
  const plan = planOrderTransition(state, request, now);
  if (!plan.ok) return { ok: false, message: plan.message };
  if (plan.events.length === 0) return { ok: false, message: NO_CHANGE_MESSAGE };
  return { ok: true, request, paymentEffect: plan.paymentEffect };
}

/** The steps an order in `state` can take now, in the sheet's order. */
export function availableOrderActions(
  state: OrderState,
  now: Date,
  context: OrderActionContext,
): OrderActionIntent[] {
  return ORDER_ACTION_INTENTS.filter((intent) => checkOrderAction(state, intent, now, context).ok);
}

/** An order id from a client: the shape of a cuid, so junk never reaches a query. */
export const orderIdSchema = z.string().trim().refine(isValidEntityId, "This order does not exist.");

/**
 * The three statuses the sheet showed when it offered a step. The server refuses the step once the
 * order is in others, so a step sent twice, or from an old page, never lands where it was not meant.
 */
export const orderStatusesSchema = z.object({
  status: z.enum(OrderStatus),
  paymentStatus: z.enum(PaymentStatus),
  fulfillmentStatus: z.enum(FulfillmentStatus),
});
export type OrderStatuses = z.output<typeof orderStatusesSchema>;

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => (value ? value : null));

/**
 * One step on an order sheet, with the statuses it was offered for. `reason` is required to cancel
 * or refund and optional elsewhere; `carrier` is required to ship. Fields a step does not use are
 * ignored by the service.
 */
export const orderActionSchema = z
  .object({
    orderId: orderIdSchema,
    intent: z.enum(ORDER_ACTION_INTENTS, { error: "Choose a step this order allows" }),
    expected: orderStatusesSchema,
    reason: optionalText(ORDER_FIELD_LIMITS.reason, `Keep it under ${ORDER_FIELD_LIMITS.reason} characters`),
    carrier: optionalText(ORDER_FIELD_LIMITS.carrier, `Keep the carrier under ${ORDER_FIELD_LIMITS.carrier} characters`),
    trackingNumber: optionalText(
      ORDER_FIELD_LIMITS.trackingNumber,
      `Keep the tracking number under ${ORDER_FIELD_LIMITS.trackingNumber} characters`,
    ),
    /** What staff confirmed was already done in the provider's dashboard; the change is recorded without calling it. */
    settledAs: z
      .enum(SETTLED_PAYMENT_EFFECTS)
      .nullish()
      .transform((value) => value ?? null),
  })
  .superRefine((input, context) => {
    const reasonMessage = isConfirmedOrderIntent(input.intent) ? REQUIRED_REASON_MESSAGES[input.intent] : undefined;
    if (reasonMessage && !input.reason) context.addIssue({ code: "custom", path: ["reason"], message: reasonMessage });
    if (input.intent === "ship" && !input.carrier) {
      context.addIssue({ code: "custom", path: ["carrier"], message: "Enter the carrier that takes the parcel" });
    }
  });
export type OrderActionInput = z.input<typeof orderActionSchema>;
export type OrderActionFields = z.output<typeof orderActionSchema>;

/** An internal note on the order's timeline. Customers never see it. */
export const orderNoteSchema = z.object({
  orderId: orderIdSchema,
  note: z
    .string()
    .trim()
    .min(1, "Write the note first")
    .max(ORDER_FIELD_LIMITS.note, `Keep the note under ${ORDER_FIELD_LIMITS.note} characters`),
});
export type OrderNoteFields = z.output<typeof orderNoteSchema>;
