import { describe, expect, it } from "vitest";

import { can } from "@/domain/access/can";
import { forbiddenMessage, missingAbility, viewOnlyMessage } from "@/domain/access/messages";
import { OWNER_ROLE_ID, closePermissions, type Permission } from "@/domain/access/permissions";
import type { StaffAccess } from "@/types/access";

function staff(keys: Permission[], overrides: Partial<StaffAccess> = {}): StaffAccess {
  return {
    roleId: "role-custom",
    roleName: "Catalog editor",
    isOwner: false,
    permissions: closePermissions(keys),
    mustChangePassword: false,
    ...overrides,
  };
}

const EDITOR = staff(["products.edit", "products.pictures", "categories.manage"]);
const OWNER = staff([], { roleId: OWNER_ROLE_ID, roleName: "Owner", isOwner: true });

describe("can", () => {
  it("refuses everything without access", () => {
    expect(can(null, "staff")).toBe(false);
    expect(can(null, "products.view")).toBe(false);
    expect(can(null, { anyOf: ["products.view"] })).toBe(false);
  });

  it("checks a single key against the effective set", () => {
    expect(can(EDITOR, "products.edit")).toBe(true);
    expect(can(EDITOR, "products.view")).toBe(true);
    expect(can(EDITOR, "products.price")).toBe(false);
  });

  it("needs every key of allOf and one key of anyOf", () => {
    expect(can(EDITOR, { allOf: ["products.edit", "categories.manage"] })).toBe(true);
    expect(can(EDITOR, { allOf: ["products.edit", "products.price"] })).toBe(false);
    expect(can(EDITOR, { anyOf: ["products.price", "products.pictures"] })).toBe(true);
    expect(can(EDITOR, { anyOf: ["products.price", "products.stock"] })).toBe(false);
  });

  it("lets any staff through 'staff' and only Owners through 'owner'", () => {
    expect(can(staff([]), "staff")).toBe(true);
    expect(can(EDITOR, "owner")).toBe(false);
    expect(can(staff(closePermissions(["users.delete", "roles.manage"])), "owner")).toBe(false);
    expect(can(OWNER, "owner")).toBe(true);
  });

  it("passes the Owner whatever the requirement, even with no stored keys", () => {
    expect(can(OWNER, "orders.refund")).toBe(true);
    expect(can(OWNER, { allOf: ["users.delete", "audit.view"] })).toBe(true);
  });
});

describe("forbiddenMessage", () => {
  it("names the role and the missing ability", () => {
    expect(forbiddenMessage(EDITOR, "products.price")).toBe(
      "Your role, Catalog editor, can't change prices. Ask an Owner or someone who manages staff if you need it.",
    );
  });

  it("names only the keys of allOf the role lacks", () => {
    const manager = staff(["orders.cancel"], { roleName: "Manager" });
    expect(missingAbility(manager, { allOf: ["orders.cancel", "orders.refund"] })).toBe("refund orders");
  });

  it("joins the keys of allOf the role lacks with or: it can do none of them", () => {
    const viewer = staff(["orders.view"], { roleName: "Viewer" });
    expect(forbiddenMessage(viewer, { allOf: ["orders.cancel", "orders.refund"] })).toBe(
      "Your role, Viewer, can't cancel orders or refund orders. Ask an Owner or someone who manages staff if you need it.",
    );
  });

  it("offers the alternatives of anyOf", () => {
    expect(missingAbility(EDITOR, { anyOf: ["products.price", "products.stock"] })).toBe(
      "change prices or change stock counts",
    );
  });

  it("says when only an Owner can", () => {
    expect(forbiddenMessage(EDITOR, "owner")).toContain("can't do this: it is for Owners only.");
  });
});

describe("viewOnlyMessage", () => {
  it("names the role and what the sheet's changes need", () => {
    const viewer = staff(["coupons.view"], { roleName: "Viewer" });
    expect(viewOnlyMessage(viewer, "coupons.manage")).toBe("View only. Your role, Viewer, can't change coupons.");
  });

  it("names the area when no single requirement says it", () => {
    expect(viewOnlyMessage(EDITOR, { noun: "products" })).toBe("View only. Your role, Catalog editor, can't change products.");
  });
});
