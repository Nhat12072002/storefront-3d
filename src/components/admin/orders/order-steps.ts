/**
 * The steps an order sheet offers, worded for one order: the button, and for a step that asks
 * first, the confirmation that says what happens to the stock, the coupon and the money. Built on
 * the server from the sheet, so the browser receives words and never the rules behind them.
 */
import { formatMoney } from "@/lib/money";
import {
  isConfirmedOrderIntent,
  MONEY_INTENTS,
  ORDER_FIELD_LIMITS,
  ORDER_REASON_LABELS,
  REQUIRED_REASON_MESSAGES,
  type ConfirmedOrderIntent,
  type OrderActionIntent,
  type SettledPaymentEffect,
} from "@/lib/validation/admin/orders";
import type { AdminOrderSheet } from "@/server/admin";

import { PAYMENT_PROVIDER_LABELS } from "./order-format";

/** Steps taken with one press: the parcel's routine progress. */
export type DirectOrderIntent = Exclude<OrderActionIntent, ConfirmedOrderIntent | "ship">;

export interface ReasonFieldCopy {
  label: string;
  hint: string;
  /** What the empty field says when the step cannot go without a reason; null when it is optional. */
  requiredMessage: string | null;
  maxLength: number;
}

/** The choice to record money that already moved in the provider's dashboard. */
export interface SettlementCopy {
  label: string;
  description: string;
  /** What the label names, sent with the step: the server refuses it once the order needs the other. */
  settledAs: SettledPaymentEffect;
}

export interface ConfirmStepCopy {
  /** A question naming the order. */
  title: string;
  /** What happens, and what stays as it is. */
  description: string;
  confirmLabel: string;
  /** The safe way out, which holds the focus when the dialog opens. */
  cancelLabel: string;
  reason: ReasonFieldCopy;
  settlement: SettlementCopy | null;
}

export interface DirectOrderStep {
  kind: "direct";
  intent: DirectOrderIntent;
  label: string;
}

/** Shipping asks for the carrier and the tracking number in a form of its own. */
export interface ShipOrderStep {
  kind: "ship";
  intent: "ship";
  label: string;
}

export interface ConfirmOrderStep {
  kind: "confirm";
  intent: ConfirmedOrderIntent;
  label: string;
  confirm: ConfirmStepCopy;
}

export type OrderStep = DirectOrderStep | ShipOrderStep | ConfirmOrderStep;

/** Verb + object, as the buttons say them. */
const STEP_LABELS: Readonly<Record<OrderActionIntent, string>> = {
  startPacking: "Start packing",
  markPacked: "Mark as packed",
  ship: "Ship order",
  markInTransit: "Mark in transit",
  markOutForDelivery: "Mark out for delivery",
  markDelivered: "Mark as delivered",
  markPaid: "Mark as paid",
  markReturned: "Record a return",
  refund: "Refund order",
  cancel: "Cancel order",
};

const REASON_HINT = "Goes on the timeline as an internal note. The customer never sees it.";

/**
 * The order number inside a dialog title. Titles are set large in a narrow dialog, so a word joiner
 * after each hyphen keeps the number on one line: the title breaks at a space, never inside it.
 */
function titleNumber(number: string): string {
  return number.replaceAll("-", "-\u2060");
}

function providerLabel(sheet: AdminOrderSheet): string {
  const provider = sheet.payments[0]?.provider;
  return provider ? PAYMENT_PROVIDER_LABELS[provider] : "the payment provider";
}

/**
 * The payment already went back, though the order still counts it as paid: a refund went through
 * while someone else changed the order, so only the payment recorded it. The step records it on the
 * order without asking the provider again.
 */
function isAlreadyRefunded(sheet: AdminOrderSheet): boolean {
  return sheet.order.paymentStatus === "SUCCEEDED" && sheet.payments[0]?.status === "REFUNDED";
}

/** What happens to the money when the order is cancelled or refunded now. */
function moneySentence(sheet: AdminOrderSheet): string {
  const { order } = sheet;
  if (order.paymentStatus !== "SUCCEEDED") return "Nothing has been charged, so the payment is voided.";
  if (order.isDemoPayment) return "It was a demo payment, so no money moves.";
  if (isAlreadyRefunded(sheet)) return "The payment already went back to the customer, so it is only recorded.";
  const amount = formatMoney(order.grandTotal, { currency: order.currency });
  return `${amount} goes back to the customer through ${providerLabel(sheet)}.`;
}

/** Worded from the same payment status the server checks the tick against. */
function settlementOf(sheet: AdminOrderSheet): SettlementCopy | null {
  if (!sheet.canSettleExternally || isAlreadyRefunded(sheet)) return null;
  const provider = providerLabel(sheet);
  return sheet.order.paymentStatus === "SUCCEEDED"
    ? {
        label: `Already refunded in the ${provider} dashboard`,
        description: `Records the refund without asking ${provider} to send the money again.`,
        settledAs: "refund",
      }
    : {
        label: `Already voided in the ${provider} dashboard`,
        description: `Records the cancellation without asking ${provider} to void the payment.`,
        settledAs: "void",
      };
}

interface ConfirmWording {
  title: string;
  description: string;
  cancelLabel: string;
}

function confirmWording(intent: ConfirmedOrderIntent, sheet: AdminOrderSheet): ConfirmWording {
  const { order } = sheet;
  switch (intent) {
    case "markPaid":
      return {
        title: `Mark ${titleNumber(order.number)} as paid?`,
        description:
          "Only when the money reached the studio another way, such as a bank transfer. Once it is paid, the order can be packed.",
        cancelLabel: "Not yet",
      };
    case "markReturned":
      return {
        title: `Record the return of ${titleNumber(order.number)}?`,
        description:
          order.status === "REFUNDED"
            ? "The parcel is recorded as back at the studio. The stock stays as it is."
            : "The parcel is recorded as back at the studio. The money and the stock stay as they are: refund the order next if the money goes back.",
        cancelLabel: "Keep it",
      };
    case "refund":
      return {
        title: `Refund ${titleNumber(order.number)}?`,
        description: `${moneySentence(sheet)} The parcel has left the studio, so the stock stays as it is.`,
        cancelLabel: "Keep it",
      };
    case "cancel": {
      const coupon = order.couponCode ? `, and the code ${order.couponCode} can be used again` : "";
      return {
        title: `Cancel ${titleNumber(order.number)}?`,
        description: `The order stops here and its pieces go back on the shelf${coupon}. ${moneySentence(sheet)}`,
        cancelLabel: "Keep the order",
      };
    }
  }
}

function confirmCopy(intent: ConfirmedOrderIntent, sheet: AdminOrderSheet): ConfirmStepCopy {
  return {
    ...confirmWording(intent, sheet),
    confirmLabel: STEP_LABELS[intent],
    reason: {
      label: ORDER_REASON_LABELS[intent],
      hint: REASON_HINT,
      requiredMessage: REQUIRED_REASON_MESSAGES[intent] ?? null,
      maxLength: ORDER_FIELD_LIMITS.reason,
    },
    settlement: MONEY_INTENTS.has(intent) ? settlementOf(sheet) : null,
  };
}

/** The steps the sheet's order can take now (`sheet.actions`), in the sheet's order, worded for it. */
export function orderSteps(sheet: AdminOrderSheet): OrderStep[] {
  return sheet.actions.map((intent): OrderStep => {
    const label = STEP_LABELS[intent];
    if (intent === "ship") return { kind: "ship", intent, label };
    if (isConfirmedOrderIntent(intent)) return { kind: "confirm", intent, label, confirm: confirmCopy(intent, sheet) };
    return { kind: "direct", intent, label };
  });
}
