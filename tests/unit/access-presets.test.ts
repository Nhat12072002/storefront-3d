import { describe, expect, it } from "vitest";

import { ALL_PERMISSIONS, PERMISSIONS, closePermissions, type Permission } from "@/domain/access/permissions";
import {
  OWNER_ROLE_ID,
  PRESET_ROLES,
  PRESET_ROLE_IDS,
  isPresetRoleId,
  roleNameKey,
  type PresetRole,
} from "@/domain/access/presets";
import { isStrictlyBelow } from "@/domain/access/rules";
import { isValidEntityId } from "@/lib/validation/review";

function preset(id: string): PresetRole {
  const role = PRESET_ROLES.find((entry) => entry.id === id);
  if (!role) throw new Error(`No preset ${id}`);
  return role;
}

// The table of design section 3, written out by hand so the test checks the presets, not repeats them.
const EXPECTED: Record<string, Permission[]> = {
  "role-manager": [
    "reports.view",
    "orders.view", "orders.fulfil", "orders.note", "orders.cancel",
    "products.view", "products.create", "products.edit", "products.price", "products.stock",
    "products.publish", "products.archive", "products.pictures",
    "categories.view", "categories.manage",
    "coupons.view", "coupons.manage",
    "customers.view", "customers.manage",
    "reviews.view", "reviews.moderate",
    "messages.view", "messages.manage",
    "newsletter.view", "newsletter.manage",
    "appearance.view",
    "seasons.view", "seasons.edit",
  ],
  "role-catalog": ["products.view", "products.edit", "products.pictures", "categories.view", "categories.manage"],
  "role-warehouse": ["orders.view", "orders.fulfil", "orders.note", "products.view", "products.stock"],
  "role-support": [
    "orders.view", "orders.note",
    "customers.view", "customers.manage",
    "reviews.view", "reviews.moderate",
    "messages.view", "messages.manage",
    "newsletter.view", "newsletter.manage",
  ],
  "role-viewer": [
    "reports.view", "orders.view", "products.view", "categories.view", "coupons.view", "customers.view",
    "reviews.view", "messages.view", "newsletter.view", "appearance.view", "seasons.view",
  ],
};

const LOWER_PRESETS = ["role-catalog", "role-warehouse", "role-support", "role-viewer"];

describe("the preset roles", () => {
  it("are the seven fixed ids, in order, each a valid entity id", () => {
    expect(PRESET_ROLES.map((role) => role.id)).toEqual([
      "role-owner",
      "role-admin",
      "role-manager",
      "role-catalog",
      "role-warehouse",
      "role-support",
      "role-viewer",
    ]);
    expect(PRESET_ROLE_IDS).toEqual(PRESET_ROLES.map((role) => role.id));
    expect(OWNER_ROLE_ID).toBe("role-owner");
    for (const id of PRESET_ROLE_IDS) expect(isValidEntityId(id)).toBe(true);
  });

  it("have unique names, name keys and descriptions", () => {
    for (const field of ["name", "nameKey", "description"] as const) {
      expect(new Set(PRESET_ROLES.map((role) => role[field])).size).toBe(PRESET_ROLES.length);
    }
    for (const role of PRESET_ROLES) expect(role.nameKey).toBe(roleNameKey(role.name));
    expect(preset("role-catalog").nameKey).toBe("catalog editor");
  });

  it("store closed, sorted key sets", () => {
    for (const role of PRESET_ROLES) expect(role.permissions).toEqual(closePermissions(role.permissions));
  });

  it("hold 42, 28, 5, 5, 10 and 11 keys below the Owner, who stores none", () => {
    expect(preset("role-owner").permissions).toEqual([]);
    expect(PRESET_ROLES.slice(1).map((role) => role.permissions.length)).toEqual([42, 28, 5, 5, 10, 11]);
  });

  it("match the preset table key for key", () => {
    expect(preset("role-admin").permissions).toEqual(ALL_PERMISSIONS);
    for (const [id, keys] of Object.entries(EXPECTED)) expect(preset(id).permissions).toEqual([...keys].sort());
  });

  it("sit strictly below one another: lower presets below Manager, Manager below Admin", () => {
    const manager = preset("role-manager").permissions;
    expect(isStrictlyBelow(manager, preset("role-admin").permissions)).toBe(true);
    for (const id of LOWER_PRESETS) expect(isStrictlyBelow(preset(id).permissions, manager)).toBe(true);
  });

  it("give the Viewer view keys only", () => {
    for (const key of preset("role-viewer").permissions) expect(key.endsWith(".view")).toBe(true);
  });

  it("keep access keys, refunds, mark paid, exports and appearance edits to Admin", () => {
    const adminOnly: Permission[] = ["orders.refund", "orders.mark_paid", "newsletter.export", "appearance.edit"];
    for (const role of PRESET_ROLES.slice(2)) {
      for (const key of role.permissions) {
        expect(adminOnly).not.toContain(key);
        expect(PERMISSIONS[key].sensitivity).not.toContain("access");
      }
    }
  });

  it("are recognised by id", () => {
    expect(isPresetRoleId("role-viewer")).toBe(true);
    expect(isPresetRoleId("clx0abc123def456ghi789jkl")).toBe(false);
  });
});

describe("roleNameKey", () => {
  it("trims, collapses inner whitespace and lower-cases", () => {
    expect(roleNameKey("  Support ")).toBe("support");
    expect(roleNameKey("Night \t  Shift\nLead")).toBe("night shift lead");
  });
});
