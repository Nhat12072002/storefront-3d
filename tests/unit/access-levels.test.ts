import { describe, expect, it } from "vitest";

import { applyLevel, keysForLevel, levelOf, levelsOf, type AccessLevel } from "@/domain/access/levels";
import {
  AREA_PERMISSIONS,
  PERMISSIONS,
  PERMISSION_AREAS,
  closePermissions,
  type PermissionArea,
} from "@/domain/access/permissions";
import { PRESET_ROLES } from "@/domain/access/presets";
import { isStrictlyBelow } from "@/domain/access/rules";

// The level table of amendment A1, written out by hand.
const EXPECTED_LEVELS: Record<PermissionArea, AccessLevel[]> = {
  reports: ["none", "view"],
  orders: ["none", "view", "edit", "full"],
  products: ["none", "view", "edit", "full"],
  categories: ["none", "view", "full"],
  coupons: ["none", "view", "full"],
  customers: ["none", "view", "full"],
  reviews: ["none", "view", "full"],
  messages: ["none", "view", "full"],
  newsletter: ["none", "view", "edit", "full"],
  appearance: ["none", "view", "full"],
  seasons: ["none", "view", "full"],
  users: ["none", "view", "edit", "full"],
  roles: ["none", "view", "full"],
  audit: ["none", "view"],
};

describe("levelsOf", () => {
  it.each(PERMISSION_AREAS)("offers the levels of the table for %s", (area) => {
    expect(levelsOf(area)).toEqual(EXPECTED_LEVELS[area]);
  });
});

describe("keysForLevel", () => {
  it("grants the edit levels of the table", () => {
    expect(keysForLevel("orders", "edit")).toEqual(["orders.fulfil", "orders.note", "orders.view"]);
    expect(keysForLevel("products", "edit")).toEqual(["products.edit", "products.pictures", "products.view"]);
    expect(keysForLevel("newsletter", "edit")).toEqual(["newsletter.manage", "newsletter.view"]);
    expect(keysForLevel("users", "edit")).toEqual([
      "users.create",
      "users.disable",
      "users.reset_password",
      "users.sign_out",
      "users.view",
    ]);
  });

  it.each(PERMISSION_AREAS)("keeps %s's levels closed, inside the area and growing", (area) => {
    const sets = levelsOf(area).map((level) => keysForLevel(area, level));
    expect(sets[0]).toEqual([]);
    expect(sets[1]).toEqual([`${area}.view`]);
    expect(sets[sets.length - 1]).toEqual(closePermissions(AREA_PERMISSIONS[area]));
    for (const [index, keys] of sets.entries()) {
      expect(keys).toEqual(closePermissions(keys));
      for (const key of keys) expect(PERMISSIONS[key].area).toBe(area);
      if (index > 0) expect(isStrictlyBelow(sets[index - 1] ?? [], keys)).toBe(true);
    }
  });

  it("refuses a level the area does not offer", () => {
    expect(() => keysForLevel("reports", "full")).toThrow();
    expect(() => keysForLevel("audit", "edit")).toThrow();
  });
});

describe("levelOf", () => {
  it("reads each level back", () => {
    for (const area of PERMISSION_AREAS) {
      for (const level of levelsOf(area)) expect(levelOf(area, keysForLevel(area, level))).toBe(level);
    }
  });

  it("reads only the area's own keys, closed", () => {
    expect(levelOf("orders", ["orders.fulfil", "orders.note", "products.create"])).toBe("edit");
    expect(levelOf("orders", ["products.view"])).toBe("none");
  });

  it("calls a mix that matches no level custom", () => {
    expect(levelOf("orders", ["orders.note"])).toBe("custom");
    expect(levelOf("products", ["products.stock"])).toBe("custom");
  });

  it("reads the presets as the role editor shows them", () => {
    const warehouse = PRESET_ROLES.find((role) => role.id === "role-warehouse")?.permissions ?? [];
    expect(levelOf("orders", warehouse)).toBe("edit");
    expect(levelOf("products", warehouse)).toBe("custom");
    expect(levelOf("users", warehouse)).toBe("none");
  });
});

describe("applyLevel", () => {
  it("replaces the area's keys and leaves the other areas alone", () => {
    const keys = closePermissions(["orders.note", "products.stock", "coupons.manage"]);
    expect(applyLevel(keys, "products", "full")).toEqual(
      closePermissions(["orders.note", "coupons.manage", ...AREA_PERMISSIONS.products]),
    );
    expect(applyLevel(keys, "orders", "none")).toEqual(closePermissions(["products.stock", "coupons.manage"]));
    expect(applyLevel(keys, "coupons", "view")).toEqual(
      closePermissions(["orders.note", "products.stock", "coupons.view"]),
    );
  });

  it("drops a custom mix for the level picked", () => {
    expect(applyLevel(["orders.note"], "orders", "view")).toEqual(["orders.view"]);
  });
});
