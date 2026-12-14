import "server-only";

import { can } from "@/domain/access/can";
import { viewOnlyMessage } from "@/domain/access/messages";
import { PERMISSIONS, type Permission } from "@/domain/access/permissions";
import {
  allowedProductGroups,
  PRODUCT_FIELD_GROUP_NAMES,
  PRODUCT_GROUP_REQUIREMENTS,
  statusChangeRequirement,
  type ProductFieldGroup,
} from "@/domain/access/product-groups";
import { joinWords } from "@/domain/access/summaries";
import { ProductStatus } from "@/generated/prisma/enums";
import type { PermissionRequirement, StaffAccess } from "@/types/access";

import type { AdminProductSheetAccess } from "./types";

/*
 * What a role may change on a product's sheet, worked out once on the server and handed to the sheet
 * as flags and sentences (the role's key set never reaches the browser). The save does not trust any
 * of it: saveProduct works the groups out again and writes only those (src/domain/access/product-groups.ts).
 */

/** Any key that saves part of the sheet: the door to saveProduct, which then writes only the groups the role holds. */
export const SAVE_PRODUCT_REQUIREMENT = {
  anyOf: ["products.edit", "products.price", "products.stock", "products.publish", "products.archive"],
} as const satisfies PermissionRequirement;

/** How each locked group is named in its note, and what the holder of its key can do. */
const LOCKED_GROUP_WORDS: Readonly<Record<ProductFieldGroup, { subject: string; verb: string }>> = {
  content: { subject: "Product details are", verb: "edit them" },
  price: { subject: "Prices are", verb: "edit them" },
  stock: { subject: "Stock counts are", verb: "edit them" },
  status: { subject: "The status is", verb: "change it" },
};

function keysOf(requirement: PermissionRequirement): readonly Permission[] {
  if (typeof requirement === "string") return [requirement];
  return "allOf" in requirement ? requirement.allOf : requirement.anyOf;
}

/** "Prices are locked for your role, Catalog editor. Someone with 'Change prices' can edit them." */
export function lockedNote(subject: string, roleName: string, keys: readonly Permission[], verb: string): string {
  const holders = joinWords(keys.map((key) => `'${PERMISSIONS[key].label}'`), "or");
  return `${subject} locked for your role, ${roleName}. Someone with ${holders} can ${verb}.`;
}

/** The choices the status section shows: archiving has its own button, so Archived shows only to bring a product back. */
function statusChoices(current: ProductStatus): ProductStatus[] {
  const choices: ProductStatus[] = [ProductStatus.DRAFT, ProductStatus.ACTIVE];
  return current === ProductStatus.ARCHIVED ? [...choices, ProductStatus.ARCHIVED] : choices;
}

/**
 * The statuses the role may choose from `current`, and the note for the moves it may not make: all of
 * them when the status group is locked, some when it holds only one of publish and archive.
 */
function statusAccess(access: StaffAccess, current: ProductStatus, isOpen: boolean) {
  const lockedStatus = LOCKED_GROUP_WORDS.status;
  if (!isOpen) {
    const keys = keysOf(PRODUCT_GROUP_REQUIREMENTS.status);
    return { statuses: [], note: lockedNote(lockedStatus.subject, access.roleName, keys, lockedStatus.verb) };
  }
  const choices = statusChoices(current);
  const statuses = choices.filter((to) => can(access, statusChangeRequirement(current, to)));
  const missing = new Set(
    choices
      .filter((to) => !statuses.includes(to))
      .flatMap((to) => keysOf(statusChangeRequirement(current, to)))
      .filter((key) => !can(access, key)),
  );
  const note = missing.size > 0 ? lockedNote("Some status changes are", access.roleName, [...missing], "make them") : null;
  return { statuses, note };
}

/** What `access` may change on the sheet of a product whose status is `status`. */
export function productSheetAccess(access: StaffAccess, status: ProductStatus): AdminProductSheetAccess {
  const groups = allowedProductGroups(access);
  const noteFor = (group: ProductFieldGroup): string | null => {
    if (groups.has(group)) return null;
    const { subject, verb } = LOCKED_GROUP_WORDS[group];
    return lockedNote(subject, access.roleName, keysOf(PRODUCT_GROUP_REQUIREMENTS[group]), verb);
  };
  const locks = Object.fromEntries(PRODUCT_FIELD_GROUP_NAMES.map((group) => [group, noteFor(group)])) as Record<
    ProductFieldGroup,
    string | null
  >;
  const { statuses, note: statusNote } = statusAccess(access, status, groups.has("status"));
  const savesSheet = groups.has("content") || groups.has("price") || groups.has("status");
  const mode = savesSheet ? "edit" : groups.has("stock") ? "stock" : "view";
  const viewOnlyNote =
    mode === "view"
      ? viewOnlyMessage(access, { noun: "products" })
      : mode === "stock"
        ? `View only, except the stock counts. Your role, ${access.roleName}, can change those under Variants.`
        : null;
  return {
    mode,
    viewOnlyNote,
    locks: { ...locks, status: statusNote },
    statuses,
    canArchive: can(access, "products.archive"),
    canAddVariant: can(access, "products.edit"),
    canSetVariantPrice: can(access, "products.price"),
    canSetVariantStock: can(access, "products.stock"),
    picturesLock: can(access, "products.pictures")
      ? null
      : lockedNote("Pictures are", access.roleName, ["products.pictures"], "render them"),
  };
}
