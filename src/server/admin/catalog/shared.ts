import "server-only";

import { io } from "next/cache";

import { getAvailableUnits, type InventoryLevel } from "@/domain/catalog/stock";
import { Prisma } from "@/generated/prisma/client";
import { ProductStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth";
import type { ProceduralFamily } from "@/lib/three/model-descriptor";
import {
  DUPLICATE_CATEGORY_SLUG_MESSAGE,
  DUPLICATE_PRODUCT_SLUG_MESSAGE,
  DUPLICATE_SKU_MESSAGE,
} from "@/lib/validation/admin/catalog";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { CacheTags } from "@/server/cache-tags";
import type { AccessRequirement, StaffSession } from "@/types/access";
import { fail, type ActionError } from "@/types/action";

import type { AdminStockLevel } from "./types";

/**
 * Pieces the admin catalogue services share: the read guard, the stock rule the admin reads, the
 * store's cache tags a catalogue write makes stale, and how a unique column refusal is recognised.
 */

/**
 * A read's first lines: the staff member, refused as not found without `requirement` (the answer the
 * page gives), then request time (the SQLite driver is synchronous, so the read stays out of the
 * prerender).
 */
export async function beginRead(requirement: AccessRequirement): Promise<StaffSession> {
  const staff = await requirePermission(requirement);
  await io();
  return staff;
}

/** Writers queue for SQLite's single write lock; give them time instead of failing. */
export const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

const UNIQUE_CONSTRAINT_VIOLATION = "P2002";

/** A unique column (slug, SKU) was taken between the check and the write. */
export function isUniqueConstraintViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_CONSTRAINT_VIOLATION;
}

export type FieldErrors = Record<string, string[]>;

const DUPLICATE_MESSAGES: ReadonlySet<string> = new Set([
  DUPLICATE_PRODUCT_SLUG_MESSAGE,
  DUPLICATE_SKU_MESSAGE,
  DUPLICATE_CATEGORY_SLUG_MESSAGE,
]);

/** A refusal with a message under each field: CONFLICT when a slug or SKU is taken, VALIDATION otherwise. */
export function refuseFields(fieldErrors: FieldErrors): { ok: false; error: ActionError } {
  const isTaken = Object.values(fieldErrors).some((messages) => messages.some((message) => DUPLICATE_MESSAGES.has(message)));
  return fail(isTaken ? "CONFLICT" : "VALIDATION", CHECK_FIELDS_MESSAGE, fieldErrors);
}

/** How the forms and the 3D legend name each procedural family. */
export const FAMILY_LABELS: Record<ProceduralFamily, string> = {
  "over-ear": "Over-ear headphones",
  earbuds: "Earbuds",
  "bookshelf-speaker": "Bookshelf speaker",
  "portable-speaker": "Portable speaker",
  soundbar: "Soundbar",
  turntable: "Turntable",
  amplifier: "Amplifier",
  "headphone-stand": "Headphone stand",
  "carry-case": "Carry case",
};

/** A variant without an Inventory row has never been stocked: nothing on the shelf, the default threshold. */
const NEVER_STOCKED: InventoryLevel = { quantity: 0, reserved: 0, lowStockThreshold: 0, allowBackorder: false };

/** One variant: out when nothing can be sold, low at or under its threshold. */
export function variantStockLevel(level: InventoryLevel | null): AdminStockLevel {
  const stock = level ?? NEVER_STOCKED;
  const available = getAvailableUnits(stock);
  if (available === 0) return "out";
  return available <= stock.lowStockThreshold ? "low" : "in";
}

/**
 * A product: out when no variant can be sold, low when any variant is low or out (it needs
 * restocking), in when every variant is above its threshold. The list's SQL applies the same rule.
 */
export function productStockLevel(levels: readonly AdminStockLevel[]): AdminStockLevel {
  if (levels.every((level) => level === "out")) return "out";
  return levels.some((level) => level !== "in") ? "low" : "in";
}

/** The store's own rule (src/server/catalog/selects.ts): active, with something to add to a cart. */
export function isStoreVisible(product: { status: ProductStatus; variantCount: number }): boolean {
  return product.status === ProductStatus.ACTIVE && product.variantCount > 0;
}

export interface ProductTagScope {
  /** The slugs the product had and has: both pages change when the slug does. */
  slugs: readonly string[];
  /** Collections it joined or left. */
  collectionSlugs?: readonly string[];
  /** In the store before the write, and after it. */
  wasVisible: boolean;
  isVisible: boolean;
}

/**
 * The store's cache tags a product write makes stale. A product the store never showed, before or
 * after, is in no cached read, so nothing expires. Otherwise: its page, every product list (shop,
 * search, rails, related), the category, brand and collection lists whose counts and cards include
 * it, and the collections it joined or left.
 */
export function productWriteTags(scope: ProductTagScope): string[] {
  if (!scope.wasVisible && !scope.isVisible) return [];
  const tags = new Set<string>([CacheTags.products, CacheTags.categories, CacheTags.brands, CacheTags.collections]);
  for (const slug of scope.slugs) tags.add(CacheTags.product(slug));
  for (const slug of scope.collectionSlugs ?? []) tags.add(CacheTags.collection(slug));
  return [...tags];
}

/**
 * A category write: the category lists and pages, and every product list, since product cards and
 * the listing index carry the category's name and place in the tree.
 */
export function categoryWriteTags(): string[] {
  return [CacheTags.categories, CacheTags.products];
}
