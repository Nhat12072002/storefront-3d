/**
 * Runs an order through its life with the shop's own state machine. Every status a seeded order has,
 * every timestamp it carries and every line of its timeline comes from planOrderTransition, so the
 * history can only contain moves the admin and the checkout could make themselves.
 */
import { STATUS_EVENT_MESSAGES, planOrderTransition, type OrderState, type TransitionRequest } from "@/domain/orders";

/** One step in an order's life. PAYMENT_FAILED cancels an order whose payment attempt was declined. */
export type Stage =
  | "PAID"
  | "PROCESSING"
  | "PACKED"
  | "SHIPPED"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "RETURNED"
  | "REFUNDED"
  | "CANCELLED"
  | "PAYMENT_FAILED";

/** Who made a change: staff are recorded as the event's actor, customers and the system are not. */
export type Actor = "customer" | "staff" | "system";

/** A timeline line that is not a status change: tracking details or an internal staff note. */
export interface StageDetail {
  type: string;
  message: string;
}

export interface TimedStage {
  stage: Stage;
  at: Date;
  /** Defaults to staff for warehouse and refund steps, to the system for the rest. */
  actor?: Actor;
  /** Written after the status lines of the step, as the order service writes them. */
  details?: readonly StageDetail[];
}

export interface LifecycleEvent {
  at: Date;
  type: string;
  message: string;
  fromStatus: string | null;
  toStatus: string | null;
  isStaffAction: boolean;
}

export interface Lifecycle {
  state: OrderState;
  events: LifecycleEvent[];
  /** When the payment last changed state: placement, capture, void or refund. */
  paymentUpdatedAt: Date;
  /** When the last timeline line was written. */
  lastChangeAt: Date;
}

const REQUEST_BY_STAGE: Readonly<Record<Stage, TransitionRequest>> = {
  PAID: { status: "PAID" },
  PROCESSING: { status: "PROCESSING" },
  PACKED: { fulfillmentStatus: "PACKED" },
  SHIPPED: { fulfillmentStatus: "SHIPPED" },
  IN_TRANSIT: { fulfillmentStatus: "IN_TRANSIT" },
  OUT_FOR_DELIVERY: { fulfillmentStatus: "OUT_FOR_DELIVERY" },
  DELIVERED: { fulfillmentStatus: "DELIVERED" },
  RETURNED: { fulfillmentStatus: "RETURNED" },
  REFUNDED: { status: "REFUNDED" },
  CANCELLED: { status: "CANCELLED" },
  PAYMENT_FAILED: { status: "CANCELLED", hasPaymentFailed: true },
};

const STAFF_STAGES: ReadonlySet<Stage> = new Set(["PROCESSING", "PACKED", "SHIPPED", "RETURNED", "REFUNDED"]);

/**
 * Lines of one step share a moment in reality, but the order page sorts its timeline by time and then
 * by id. Seeded ids are hashes, so each further line of a step is written one second later to keep
 * "Order shipped" ahead of "Parcel handed to the carrier".
 */
const MS_BETWEEN_LINES_OF_A_STEP = 1_000;

/** Type of the first timeline line, written when the order is placed (OrderEvent.type). */
export const CREATED_EVENT_TYPE = "created";

export const NEW_ORDER_STATE: OrderState = {
  status: "PENDING",
  paymentStatus: "PENDING",
  fulfillmentStatus: "UNFULFILLED",
  paidAt: null,
  shippedAt: null,
  deliveredAt: null,
  cancelledAt: null,
};

function placedEvent(placedAt: Date): LifecycleEvent {
  return {
    at: placedAt,
    type: CREATED_EVENT_TYPE,
    message: STATUS_EVENT_MESSAGES.PENDING,
    fromStatus: null,
    toStatus: NEW_ORDER_STATE.status,
    isStaffAction: false,
  };
}

type EventLine = Omit<LifecycleEvent, "at" | "isStaffAction">;

function stepEvents(step: TimedStage, lines: readonly EventLine[]): LifecycleEvent[] {
  const isStaffAction = (step.actor ?? (STAFF_STAGES.has(step.stage) ? "staff" : "system")) === "staff";
  return lines.map((line, index) => ({
    ...line,
    at: new Date(step.at.getTime() + index * MS_BETWEEN_LINES_OF_A_STEP),
    isStaffAction,
  }));
}

/** Apply the stages in order. Throws if a stage is not a legal move, which would be a bug in the seed. */
export function runLifecycle(placedAt: Date, stages: readonly TimedStage[]): Lifecycle {
  let state = NEW_ORDER_STATE;
  let paymentUpdatedAt = placedAt;
  const events = [placedEvent(placedAt)];
  for (const step of stages) {
    const plan = planOrderTransition(state, REQUEST_BY_STAGE[step.stage], step.at);
    if (!plan.ok) {
      throw new Error(`A seeded order placed ${placedAt.toISOString()} cannot move to ${step.stage}: ${plan.message}`);
    }
    if (plan.paymentEffect !== "none") paymentUpdatedAt = step.at;
    const details = (step.details ?? []).map((detail) => ({ ...detail, fromStatus: null, toStatus: null }));
    events.push(...stepEvents(step, [...plan.events, ...details]));
    state = plan.next;
  }
  const lastChangeAt = events.reduce((last, event) => (event.at > last ? event.at : last), placedAt);
  return { state, events, paymentUpdatedAt, lastChangeAt };
}
