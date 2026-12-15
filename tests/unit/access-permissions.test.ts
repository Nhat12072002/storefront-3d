import { describe, expect, it } from "vitest";

import {
  ALL_PERMISSIONS,
  AREA_LABELS,
  AREA_PERMISSIONS,
  OWNER_ROLE_ID,
  PERMISSIONS,
  PERMISSION_AREAS,
  SENSITIVITIES,
  closePermissions,
  effectivePermissions,
  implicationsOf,
  includedBy,
  isPermission,
  permissionsFromJson,
  type Permission,
} from "@/domain/access/permissions";

const KEYS = Object.keys(PERMISSIONS) as Permission[];

describe("the permission catalogue", () => {
  it("has 42 keys in 14 areas, each named after its area", () => {
    expect(KEYS).toHaveLength(42);
    expect(PERMISSION_AREAS).toHaveLength(14);
    for (const key of KEYS) expect(key.startsWith(`${PERMISSIONS[key].area}.`)).toBe(true);
    for (const area of PERMISSION_AREAS) {
      expect(AREA_LABELS[area]).toBeTruthy();
      expect(AREA_PERMISSIONS[area][0]).toBe(`${area}.view`);
    }
    expect(PERMISSION_AREAS.flatMap((area) => AREA_PERMISSIONS[area])).toHaveLength(42);
  });

  it("words every key once, in the shapes the messages need", () => {
    const labels = KEYS.map((key) => PERMISSIONS[key].label);
    expect(new Set(labels).size).toBe(labels.length);
    for (const key of KEYS) {
      const { label, phrase, description, sensitivity } = PERMISSIONS[key];
      expect(label.charAt(0)).toBe(label.charAt(0).toUpperCase());
      expect(phrase.charAt(0)).toBe(phrase.charAt(0).toLowerCase());
      expect(description.endsWith(".")).toBe(true);
      for (const tag of sensitivity) expect(SENSITIVITIES).toContain(tag);
    }
  });

  it("lists every key sorted in ALL_PERMISSIONS", () => {
    expect(ALL_PERMISSIONS).toHaveLength(42);
    expect([...ALL_PERMISSIONS]).toEqual([...KEYS].sort());
    expect(closePermissions(ALL_PERMISSIONS)).toEqual(ALL_PERMISSIONS);
  });

  it("recognises catalogue keys only", () => {
    expect(isPermission("orders.refund")).toBe(true);
    expect(isPermission("orders.delete")).toBe(false);
    expect(isPermission("toString")).toBe(false);
    expect(isPermission(42)).toBe(false);
  });
});

describe("implications", () => {
  it("brings the area's view key with every other key", () => {
    for (const key of KEYS) {
      const viewKey = `${PERMISSIONS[key].area}.view`;
      if (key === viewKey) continue;
      expect(implicationsOf(key)).toContain(viewKey);
    }
  });

  it("leaves view keys standing alone", () => {
    for (const area of PERMISSION_AREAS) expect(implicationsOf(`${area}.view` as Permission)).toEqual([]);
  });

  it("makes products.create carry edit, price and stock", () => {
    expect(implicationsOf("products.create")).toEqual([
      "products.edit",
      "products.price",
      "products.stock",
      "products.view",
    ]);
    expect(implicationsOf("products.edit")).toEqual(["products.view"]);
  });

  it("never crosses areas", () => {
    for (const key of KEYS) {
      for (const implied of implicationsOf(key)) expect(PERMISSIONS[implied].area).toBe(PERMISSIONS[key].area);
    }
  });

  it("names the held keys that include a key", () => {
    expect(includedBy("products.price", ["products.create", "products.edit"])).toEqual(["products.create"]);
    expect(includedBy("products.view", ["products.edit"])).toEqual(["products.edit"]);
    expect(includedBy("products.create", ["products.create"])).toEqual([]);
  });
});

describe("closePermissions", () => {
  it("drops unknown keys, adds implied ones and sorts without duplicates", () => {
    expect(closePermissions(["orders.refund", "nope", "orders.refund", "audit.view"])).toEqual([
      "audit.view",
      "orders.refund",
      "orders.view",
    ]);
  });

  it("is idempotent", () => {
    const once = closePermissions(["products.create", "users.delete", "coupons.manage"]);
    expect(closePermissions(once)).toEqual(once);
  });

  it("gives nothing for nothing", () => {
    expect(closePermissions([])).toEqual([]);
  });
});

describe("permissionsFromJson", () => {
  it.each([null, undefined, "orders.view", 42, {}, { 0: "orders.view" }])("reads %j as no keys", (value) => {
    expect(permissionsFromJson(value)).toEqual([]);
  });

  it("keeps the known keys of an array and closes them", () => {
    expect(permissionsFromJson(["seasons.edit", 7, null, "seasons.delete", { key: "x" }])).toEqual([
      "seasons.edit",
      "seasons.view",
    ]);
  });
});

describe("effectivePermissions", () => {
  it("gives the Owner role every key, whatever it stores", () => {
    expect(effectivePermissions(OWNER_ROLE_ID, [])).toEqual(ALL_PERMISSIONS);
    expect(effectivePermissions(OWNER_ROLE_ID, "garbage")).toEqual(ALL_PERMISSIONS);
  });

  it("reads any other role's stored keys", () => {
    expect(effectivePermissions("role-support", ["orders.note"])).toEqual(["orders.note", "orders.view"]);
    expect(effectivePermissions("role-admin", null)).toEqual([]);
  });
});
