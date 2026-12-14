import { describe, expect, it } from "vitest";

import { can } from "@/domain/access/can";
import { orderIntentRequirement } from "@/domain/access/order-steps";
import { closePermissions, type Permission } from "@/domain/access/permissions";
import { PRESET_ROLES } from "@/domain/access/presets";
import type { PaymentEffect } from "@/domain/orders";
import { ORDER_ACTION_INTENTS, type OrderActionIntent } from "@/lib/validation/admin/orders";
import type { StaffAccess } from "@/types/access";

const FULFILMENT_STEPS: OrderActionIntent[] = [
  "startPacking",
  "markPacked",
  "ship",
  "markInTransit",
  "markOutForDelivery",
  "markDelivered",
  "markReturned",
];

function presetAccess(id: string): StaffAccess {
  const preset = PRESET_ROLES.find((role) => role.id === id);
  if (!preset) throw new Error(`No preset ${id}`);
  return {
    roleId: id,
    roleName: preset.name,
    isOwner: false,
    permissions: preset.permissions,
    mustChangePassword: false,
  };
}

describe("orderIntentRequirement", () => {
  it("maps every step of the order sheet", () => {
    const effects: PaymentEffect[] = ["none", "capture", "void", "refund"];
    for (const intent of ORDER_ACTION_INTENTS) {
      for (const effect of effects) expect(orderIntentRequirement(intent, effect)).toBeTruthy();
    }
  });

  it.each(FULFILMENT_STEPS)("needs orders.fulfil to %s", (intent) => {
    expect(orderIntentRequirement(intent, "none")).toBe("orders.fulfil");
  });

  it.each([
    ["markPaid", "capture", "orders.mark_paid"],
    ["refund", "refund", "orders.refund"],
    ["cancel", "void", "orders.cancel"],
  ] as [OrderActionIntent, PaymentEffect, Permission][])("needs one key to %s (%s)", (intent, effect, key) => {
    expect(orderIntentRequirement(intent, effect)).toBe(key);
  });

  it("needs cancel and refund to cancel a captured payment", () => {
    expect(orderIntentRequirement("cancel", "refund")).toEqual({ allOf: ["orders.cancel", "orders.refund"] });
  });

  it("adds the money key to any step that would move money", () => {
    expect(orderIntentRequirement("markDelivered", "capture")).toEqual({
      allOf: ["orders.fulfil", "orders.mark_paid"],
    });
  });

  it("lets a Manager cancel only unpaid orders, and Warehouse fulfil but not cancel", () => {
    const manager = presetAccess("role-manager");
    expect(can(manager, orderIntentRequirement("cancel", "void"))).toBe(true);
    expect(can(manager, orderIntentRequirement("cancel", "refund"))).toBe(false);
    expect(can(manager, orderIntentRequirement("markPaid", "capture"))).toBe(false);

    const warehouse = presetAccess("role-warehouse");
    expect(can(warehouse, orderIntentRequirement("ship", "none"))).toBe(true);
    expect(can(warehouse, orderIntentRequirement("cancel", "void"))).toBe(false);

    const refunds = { ...warehouse, permissions: closePermissions(["orders.cancel", "orders.refund"]) };
    expect(can(refunds, orderIntentRequirement("cancel", "refund"))).toBe(true);
  });
});
