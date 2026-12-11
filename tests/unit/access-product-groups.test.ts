import { describe, expect, it } from "vitest";

import { can } from "@/domain/access/can";
import { closePermissions, type Permission } from "@/domain/access/permissions";
import { PRESET_ROLES } from "@/domain/access/presets";
import {
  PRODUCT_FIELD_GROUPS,
  PRODUCT_FIELD_GROUP_NAMES,
  PRODUCT_ROW_KEYS,
  allowedProductGroups,
  statusChangeRequirement,
} from "@/domain/access/product-groups";
import type { ProductStatus } from "@/generated/prisma/enums";
import { productSheetSchema } from "@/lib/validation/admin/catalog";
import type { StaffAccess } from "@/types/access";

function access(keys: Permission[], overrides: Partial<StaffAccess> = {}): StaffAccess {
  return {
    roleId: "role-custom",
    roleName: "Custom",
    isOwner: false,
    permissions: closePermissions(keys),
    mustChangePassword: false,
    ...overrides,
  };
}

function presetKeys(id: string): Permission[] {
  return [...(PRESET_ROLES.find((role) => role.id === id)?.permissions ?? [])];
}

/** Every field the sheet posts, read off the schema itself so a new field cannot slip past the groups. */
function sheetFields(): string[] {
  const sheet = productSheetSchema.in.shape;
  const variantRow = sheet.variants.element.shape;
  return [...Object.keys(sheet), ...Object.keys(variantRow).map((field) => `variants[].${field}`)];
}

describe("PRODUCT_FIELD_GROUPS", () => {
  it("puts every field of the product sheet in exactly one group, or among the row keys", () => {
    const placed = [...PRODUCT_FIELD_GROUP_NAMES.flatMap((group) => PRODUCT_FIELD_GROUPS[group]), ...PRODUCT_ROW_KEYS];
    expect(new Set(placed).size).toBe(placed.length);
    expect([...placed].sort()).toEqual(sheetFields().sort());
  });
});

describe("allowedProductGroups", () => {
  it.each([
    ["Catalog editor", presetKeys("role-catalog"), ["content"]],
    ["Warehouse", presetKeys("role-warehouse"), ["stock"]],
    ["Manager", presetKeys("role-manager"), ["content", "price", "stock", "status"]],
    ["Viewer", presetKeys("role-viewer"), []],
    ["archive only", ["products.archive"], ["status"]],
    ["create", ["products.create"], ["content", "price", "stock"]],
  ] as [string, Permission[], string[]][])("%s writes %j", (_label, keys, groups) => {
    expect([...allowedProductGroups(access(keys))].sort()).toEqual([...groups].sort());
  });

  it("gives the Owner every group", () => {
    const owner = access([], { isOwner: true, roleName: "Owner", roleId: "role-owner" });
    expect([...allowedProductGroups(owner)]).toEqual([...PRODUCT_FIELD_GROUP_NAMES]);
  });
});

describe("statusChangeRequirement", () => {
  it.each([
    ["DRAFT", "ACTIVE", "products.publish"],
    ["ACTIVE", "DRAFT", "products.publish"],
    ["DRAFT", "ARCHIVED", "products.archive"],
    ["ACTIVE", "ARCHIVED", "products.archive"],
    ["ARCHIVED", "DRAFT", "products.archive"],
    ["ARCHIVED", "ACTIVE", { allOf: ["products.archive", "products.publish"] }],
  ] as [ProductStatus, ProductStatus, unknown][])("%s to %s needs %j", (from, to, requirement) => {
    expect(statusChangeRequirement(from, to)).toEqual(requirement);
  });

  it("needs nothing more when the status stays", () => {
    for (const status of ["DRAFT", "ACTIVE", "ARCHIVED"] as ProductStatus[]) {
      expect(can(access(["products.view"]), statusChangeRequirement(status, status))).toBe(true);
    }
  });

  it("keeps a publisher from reviving an archived product onto the shelf", () => {
    const publisher = access(["products.publish"]);
    expect(can(publisher, statusChangeRequirement("DRAFT", "ACTIVE"))).toBe(true);
    expect(can(publisher, statusChangeRequirement("ARCHIVED", "ACTIVE"))).toBe(false);
  });
});
