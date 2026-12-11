/**
 * The permission each order step needs. A step's base key comes from its intent; the money it moves
 * adds the key for that money. Cancelling an unpaid order only voids the attempt (orders.cancel),
 * but cancelling a captured payment refunds it, so it needs orders.refund as well. Deriving the money
 * key from the planned payment effect, rather than listing cases, keeps a future step that moves
 * money from slipping through on its base key alone.
 */
import type { PaymentEffect } from "@/domain/orders";
import type { OrderActionIntent } from "@/lib/validation/admin/orders";
import type { PermissionRequirement } from "@/types/access";

import type { Permission } from "./permissions";

const INTENT_PERMISSIONS: Readonly<Record<OrderActionIntent, Permission>> = {
  startPacking: "orders.fulfil",
  markPacked: "orders.fulfil",
  ship: "orders.fulfil",
  markInTransit: "orders.fulfil",
  markOutForDelivery: "orders.fulfil",
  markDelivered: "orders.fulfil",
  markReturned: "orders.fulfil",
  markPaid: "orders.mark_paid",
  refund: "orders.refund",
  cancel: "orders.cancel",
};

/** Taking or giving back money needs its own key; voiding an unpaid attempt is part of cancelling. */
const EFFECT_PERMISSIONS: Readonly<Record<PaymentEffect, Permission | null>> = {
  none: null,
  capture: "orders.mark_paid",
  void: null,
  refund: "orders.refund",
};

/** `effect` is the plan's payment effect for this order as it is now (checkOrderAction's paymentEffect). */
export function orderIntentRequirement(intent: OrderActionIntent, effect: PaymentEffect): PermissionRequirement {
  const base = INTENT_PERMISSIONS[intent];
  const money = EFFECT_PERMISSIONS[effect];
  return money === null || money === base ? base : { allOf: [base, money] };
}
