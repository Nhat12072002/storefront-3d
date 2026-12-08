/**
 * The course of an order, from payment to delivery or to one of the ways an order ends early, as timed
 * steps for ./lifecycle.ts. Steps later than the moment of seeding are dropped, so an order placed two
 * days ago is simply still on its way, exactly as it would be in a running shop.
 */
import { MINUTES_PER_DAY, MINUTES_PER_HOUR, minutesAfter } from "../../support/clock";
import type { Rng } from "../../support/random";

import type { StageDetail, TimedStage } from "./lifecycle";

export type Outcome = "completed" | "returned" | "cancelled-by-customer" | "cancelled-by-staff" | "abandoned";

/** How generated orders end. Most arrive and stay; a few are returned or never get going. */
export const OUTCOME_WEIGHTS: Readonly<Record<Outcome, number>> = {
  completed: 0.913,
  returned: 0.045,
  "cancelled-by-customer": 0.02,
  "cancelled-by-staff": 0.007,
  abandoned: 0.015,
};

export const OUTCOMES = Object.keys(OUTCOME_WEIGHTS) as Outcome[];

/** True for the outcomes that cancel the order, which gives its coupon redemption back. */
export function isCancellingOutcome(outcome: Outcome): boolean {
  return outcome === "cancelled-by-customer" || outcome === "cancelled-by-staff" || outcome === "abandoned";
}

type MinuteRange = readonly [min: number, max: number];

/** Minutes between two steps. A return arrives within the 30-day return window. */
const DELAY = {
  payment: [1, 6],
  startPacking: [3 * MINUTES_PER_HOUR, 20 * MINUTES_PER_HOUR],
  packing: [MINUTES_PER_HOUR, 6 * MINUTES_PER_HOUR],
  handover: [MINUTES_PER_HOUR, 18 * MINUTES_PER_HOUR],
  firstScan: [3 * MINUTES_PER_HOUR, 10 * MINUTES_PER_HOUR],
  outForDelivery: [2 * MINUTES_PER_HOUR, 7 * MINUTES_PER_HOUR],
  deliveryJitter: [-3 * MINUTES_PER_HOUR, 3 * MINUTES_PER_HOUR],
  customerCancel: [20, 170],
  staffCancel: [MINUTES_PER_HOUR, 4 * MINUTES_PER_HOUR],
  unpaidVoid: [30, 3 * MINUTES_PER_HOUR],
  returnArrives: [4 * MINUTES_PER_DAY, 21 * MINUTES_PER_DAY],
  refund: [MINUTES_PER_DAY, 3 * MINUTES_PER_DAY],
} as const satisfies Record<string, MinuteRange>;

/** Shortest gaps that keep the carrier's scans in order however the random delays fall. */
const MIN_MINUTES_FIRST_SCAN_TO_DELIVERY = 3 * MINUTES_PER_HOUR;
const MIN_MINUTES_FIRST_SCAN_TO_OUT_FOR_DELIVERY = 30;

/** OrderEvent.type of a staff-only note: NOTE_EVENT_TYPE in src/server/orders/mappers.ts, which is server-only. */
const NOTE_EVENT_TYPE = "note";
const STAFF_CANCEL_NOTES = [
  "Customer emailed to cancel before packing.",
  "Cancelled at the customer's request: they ordered the wrong colour.",
  "Customer asked to cancel and reorder with a different shipping address.",
] as const;

export interface StoryInput {
  placedAt: Date;
  outcome: Outcome;
  /** Delivery window of the shipping method, in days after handover. */
  transitDays: { min: number; max: number };
  /** The line written when the parcel is handed over, naming carrier and tracking number. */
  tracking: StageDetail;
}

function after(from: Date, range: MinuteRange, rng: Rng): Date {
  return minutesAfter(from, rng.int(range[0], range[1]));
}

function latestDate(first: Date, second: Date): Date {
  return first > second ? first : second;
}

/** From the first scan to the doorstep: in transit, out for delivery, delivered. */
function carrierSteps(shippedAt: Date, input: StoryInput, rng: Rng): TimedStage[] {
  const inTransitAt = after(shippedAt, DELAY.firstScan, rng);
  const transitMinutes = rng.int(input.transitDays.min, input.transitDays.max) * MINUTES_PER_DAY;
  const deliveredAt = latestDate(
    after(minutesAfter(shippedAt, transitMinutes), DELAY.deliveryJitter, rng),
    minutesAfter(inTransitAt, MIN_MINUTES_FIRST_SCAN_TO_DELIVERY),
  );
  const outForDeliveryAt = latestDate(
    minutesAfter(deliveredAt, -rng.int(DELAY.outForDelivery[0], DELAY.outForDelivery[1])),
    minutesAfter(inTransitAt, MIN_MINUTES_FIRST_SCAN_TO_OUT_FOR_DELIVERY),
  );
  return [
    { stage: "IN_TRANSIT", at: inTransitAt },
    { stage: "OUT_FOR_DELIVERY", at: outForDeliveryAt },
    { stage: "DELIVERED", at: deliveredAt },
  ];
}

/** Packing and handover, then the carrier. */
function fulfilmentSteps(paidAt: Date, input: StoryInput, rng: Rng): TimedStage[] {
  const processingAt = after(paidAt, DELAY.startPacking, rng);
  const packedAt = after(processingAt, DELAY.packing, rng);
  const shippedAt = after(packedAt, DELAY.handover, rng);
  return [
    { stage: "PROCESSING", at: processingAt },
    { stage: "PACKED", at: packedAt },
    { stage: "SHIPPED", at: shippedAt, details: [input.tracking] },
    ...carrierSteps(shippedAt, input, rng),
  ];
}

function returnSteps(deliveredAt: Date, rng: Rng): TimedStage[] {
  const returnedAt = after(deliveredAt, DELAY.returnArrives, rng);
  return [
    { stage: "RETURNED", at: returnedAt },
    { stage: "REFUNDED", at: after(returnedAt, DELAY.refund, rng) },
  ];
}

function staffCancelSteps(paidAt: Date, rng: Rng): TimedStage[] {
  const processingAt = after(paidAt, DELAY.startPacking, rng);
  const note: StageDetail = { type: NOTE_EVENT_TYPE, message: rng.pick(STAFF_CANCEL_NOTES) };
  return [
    { stage: "PROCESSING", at: processingAt },
    { stage: "CANCELLED", at: after(processingAt, DELAY.staffCancel, rng), actor: "staff", details: [note] },
  ];
}

/** Every step of the order's life, including the ones that have not happened yet. */
export function planStages(input: StoryInput, rng: Rng): TimedStage[] {
  if (input.outcome === "abandoned") {
    return [{ stage: "CANCELLED", at: after(input.placedAt, DELAY.unpaidVoid, rng), actor: "system" }];
  }
  const paid: TimedStage = { stage: "PAID", at: after(input.placedAt, DELAY.payment, rng) };
  if (input.outcome === "cancelled-by-customer") {
    return [paid, { stage: "CANCELLED", at: after(paid.at, DELAY.customerCancel, rng), actor: "customer" }];
  }
  if (input.outcome === "cancelled-by-staff") return [paid, ...staffCancelSteps(paid.at, rng)];
  const fulfilment = fulfilmentSteps(paid.at, input, rng);
  const delivered = fulfilment[fulfilment.length - 1];
  if (input.outcome === "returned" && delivered) return [paid, ...fulfilment, ...returnSteps(delivered.at, rng)];
  return [paid, ...fulfilment];
}

/** The steps that have happened by `now`. */
export function stagesUntil(stages: readonly TimedStage[], now: Date): TimedStage[] {
  return stages.filter((step) => step.at <= now);
}
