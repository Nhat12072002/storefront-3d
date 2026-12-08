/**
 * A year of orders, oldest first. Each order is drafted (./drafts.ts), given a coupon if the shopper
 * tried one and the checkout would accept it, priced like the checkout prices it, and run through the
 * state machine up to the moment of seeding.
 */
import { generateOrderNumber, hasShipped } from "@/domain/orders";
import type { AddressSnapshot } from "@/types/order";

import { minutesAfter, minutesBefore } from "../../support/clock";
import type { Rng } from "../../support/random";
import type { CouponRecord, ShippingMethodRecord } from "../commerce";
import type { Person } from "../people";

import type { BasketLine } from "./basket";
import { CouponLedger, applyCouponCode, chooseCoupon, type AppliedCoupon, type CouponCart } from "./coupons";
import { draftGeneratedOrder, draftRecipeOrder, type DraftContext, type OrderDraft } from "./drafts";
import { planShipment, trackingMessage, type Shipment } from "./fulfilment";
import { runLifecycle, type Lifecycle, type TimedStage } from "./lifecycle";
import { priceOrder, subtotalOf, type OrderTotals } from "./pricing";
import { ORDER_RECIPES, type OrderRecipe, type ScriptStep } from "./recipes";
import { scheduleOrderTimes } from "./schedule";
import { isCancellingOutcome, planStages, stagesUntil } from "./timeline";

/** Orders in the generated history, besides the hand-written ones of ./recipes.ts. */
export const GENERATED_ORDER_COUNT = 320;

const MAX_ORDER_NUMBER_ATTEMPTS = 50;

/**
 * Reason stored on a declined demo payment: DECLINE_REASON in src/lib/payments/demo-provider.ts,
 * which is server-only and cannot be imported here.
 */
const DEMO_DECLINE_REASON =
  'The demo payment was declined because the email address contains "+decline". ' +
  "Use another email address to place the order.";

export interface HistoryContext extends DraftContext {
  now: Date;
  coupons: readonly CouponRecord[];
}

export interface GeneratedOrder {
  number: string;
  placedAt: Date;
  customer: Person;
  shippingAddress: AddressSnapshot;
  billingAddress: AddressSnapshot;
  lines: readonly BasketLine[];
  method: ShippingMethodRecord;
  coupon: CouponRecord | null;
  totals: OrderTotals;
  lifecycle: Lifecycle;
  /** Set once the parcel was handed to the carrier. */
  shipment: Shipment | null;
  customerNote: string | null;
  failureReason: string | null;
}

interface OrderPlan {
  key: string;
  placedAt: Date;
  recipe: OrderRecipe | null;
}

function planOrders(context: HistoryContext, rng: Rng): OrderPlan[] {
  const generated = scheduleOrderTimes(context.now, GENERATED_ORDER_COUNT, rng.fork("schedule")).map((placedAt, index) => ({
    key: `order-${index}`,
    placedAt,
    recipe: null,
  }));
  const recipes = ORDER_RECIPES.map((recipe) => ({
    key: `recipe-${recipe.key}`,
    placedAt: minutesBefore(context.now, recipe.placedMinutesAgo),
    recipe,
  }));
  return [...generated, ...recipes].sort(
    (a, b) => a.placedAt.getTime() - b.placedAt.getTime() || a.key.localeCompare(b.key),
  );
}

function scriptedStages(script: readonly ScriptStep[], placedAt: Date, shipment: Shipment): TimedStage[] {
  return script.map(([stage, minutes, actor]) => ({
    stage,
    at: minutesAfter(placedAt, minutes),
    ...(actor ? { actor } : {}),
    ...(stage === "SHIPPED" ? { details: [{ type: "fulfillment", message: trackingMessage(shipment) }] } : {}),
  }));
}

function storyStages(draft: OrderDraft, shipment: Shipment, rng: Rng): TimedStage[] {
  if ("script" in draft.story) return scriptedStages(draft.story.script, draft.placedAt, shipment);
  return planStages(
    {
      placedAt: draft.placedAt,
      outcome: draft.story.outcome,
      transitDays: { min: draft.method.seed.minDays, max: draft.method.seed.maxDays },
      tracking: { type: "fulfillment", message: trackingMessage(shipment) },
    },
    rng,
  );
}

function settleCoupon(draft: OrderDraft, context: HistoryContext, ledger: CouponLedger, rng: Rng): AppliedCoupon | null {
  const cart: CouponCart = {
    email: draft.customer.email,
    subtotal: subtotalOf(draft.lines),
    placedAt: draft.placedAt,
    willBeCancelled: "outcome" in draft.story && isCancellingOutcome(draft.story.outcome),
  };
  if (draft.couponCode === null) return null;
  if (draft.couponCode !== undefined) return applyCouponCode(draft.couponCode, context.coupons, ledger, cart);
  return chooseCoupon(context.coupons, ledger, cart, rng);
}

class OrderNumbers {
  private readonly used = new Set<string>();

  next(rng: Rng): string {
    for (let attempt = 0; attempt < MAX_ORDER_NUMBER_ATTEMPTS; attempt += 1) {
      const number = generateOrderNumber((exclusiveMax) => rng.int(0, exclusiveMax - 1));
      if (!this.used.has(number)) {
        this.used.add(number);
        return number;
      }
    }
    throw new Error("Could not find an unused order number.");
  }
}

interface HistoryState {
  context: HistoryContext;
  ledger: CouponLedger;
  numbers: OrderNumbers;
}

function completeOrder(draft: OrderDraft, state: HistoryState, rng: Rng): GeneratedOrder {
  const coupon = settleCoupon(draft, state.context, state.ledger, rng.fork("coupon"));
  const totals = priceOrder({
    lines: draft.lines,
    coupon,
    method: draft.method,
    methods: state.context.methods,
    destination: draft.shippingAddress,
  });
  const shipment = planShipment(draft.shippingAddress.country, draft.method.seed.code, rng.fork("shipment"));
  const stages = stagesUntil(storyStages(draft, shipment, rng.fork("timeline")), state.context.now);
  const lifecycle = runLifecycle(draft.placedAt, stages);
  state.ledger.recordOrder(draft.customer.email, coupon?.record.seed.code ?? null, lifecycle.state.cancelledAt);
  return {
    number: state.numbers.next(rng.fork("number")),
    placedAt: draft.placedAt,
    customer: draft.customer,
    shippingAddress: draft.shippingAddress,
    billingAddress: draft.billingAddress,
    lines: draft.lines,
    method: draft.method,
    coupon: coupon?.record ?? null,
    totals,
    lifecycle,
    shipment: hasShipped(lifecycle.state.fulfillmentStatus) ? shipment : null,
    customerNote: draft.customerNote,
    failureReason: lifecycle.state.paymentStatus === "FAILED" ? DEMO_DECLINE_REASON : null,
  };
}

/** Every seeded order, oldest first. */
export function generateOrderHistory(context: HistoryContext, rng: Rng): GeneratedOrder[] {
  const state: HistoryState = { context, ledger: new CouponLedger(), numbers: new OrderNumbers() };
  return planOrders(context, rng).map((plan) => {
    const orderRng = rng.fork(plan.key);
    const draft = plan.recipe
      ? draftRecipeOrder(plan.recipe, context, plan.placedAt, orderRng.fork("draft"))
      : draftGeneratedOrder(context, plan.placedAt, orderRng.fork("draft"));
    return completeOrder(draft, state, orderRng);
  });
}
