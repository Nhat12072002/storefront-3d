/**
 * The product sheet in permission groups. The sheet always posts every field (locked controls post
 * their current values), so it validates as a whole; the save then writes only the groups the actor
 * holds. A locked group is never written, so a tampered form cannot change it and there is nothing
 * stale to compare.
 *
 * Field names follow productSheetSchema (src/lib/validation/admin/catalog.ts); `variants[].x` is a
 * field of each variant row. A unit test checks that every field of the schema sits in exactly one
 * group, or among the row keys.
 */
import type { ProductStatus } from "@/generated/prisma/enums";
import type { PermissionRequirement, StaffAccess } from "@/types/access";

import { can } from "./can";

export const PRODUCT_FIELD_GROUP_NAMES = ["content", "price", "stock", "status"] as const;
export type ProductFieldGroup = (typeof PRODUCT_FIELD_GROUP_NAMES)[number];

export const PRODUCT_FIELD_GROUPS: Readonly<Record<ProductFieldGroup, readonly string[]>> = {
  content: [
    "name",
    "slug",
    "tagline",
    "description",
    "materials",
    "dimensions",
    "weightGrams",
    "brandId",
    "categoryId",
    "isFeatured",
    "badge",
    "tags",
    "highlights",
    "specs",
    "faqs",
    "collectionIds",
    "defaultVariantId",
    "seoTitle",
    "seoDescription",
    "family",
    "params",
    "variants[].sku",
  ],
  price: ["basePrice", "compareAtPrice", "variants[].price", "variants[].compareAtPrice"],
  stock: ["variants[].stock", "variants[].stockWas"],
  status: ["status"],
};

/** The variant list and each row's id: they say which rows the groups' values belong to, and are never written. */
export const PRODUCT_ROW_KEYS: readonly string[] = ["variants", "variants[].id"];

/** What opens each group. Either status key opens the status group; statusChangeRequirement then judges the move. */
export const PRODUCT_GROUP_REQUIREMENTS: Readonly<Record<ProductFieldGroup, PermissionRequirement>> = {
  content: "products.edit",
  price: "products.price",
  stock: "products.stock",
  status: { anyOf: ["products.publish", "products.archive"] },
};

export function allowedProductGroups(access: StaffAccess): ReadonlySet<ProductFieldGroup> {
  return new Set(PRODUCT_FIELD_GROUP_NAMES.filter((group) => can(access, PRODUCT_GROUP_REQUIREMENTS[group])));
}

/**
 * What a status change needs beyond the status group. DRAFT <-> ACTIVE: publish. Into the archive or
 * from it to DRAFT: archive. ARCHIVED -> ACTIVE: both, since it brings the product back and puts it on
 * sale. No change needs nothing more.
 */
export function statusChangeRequirement(from: ProductStatus, to: ProductStatus): PermissionRequirement {
  if (from === to) return { allOf: [] };
  if (from === "ARCHIVED" && to === "ACTIVE") return { allOf: ["products.archive", "products.publish"] };
  if (from === "ARCHIVED" || to === "ARCHIVED") return "products.archive";
  return "products.publish";
}
