/**
 * How the admin catalogue words its states and figures. Pure, safe on the server and the client.
 */
import type { CountNoun, StatusTone } from "@/components/admin/kit";
import type { ProductStatus } from "@/generated/prisma/enums";
import { formatMoney, type Money } from "@/lib/money";
import type { ProductImageView } from "@/lib/product-images";
import type { AdminPicturesState, AdminStockLevel } from "@/server/admin/catalog/types";

const CENTS_PER_UNIT = 100;
const CAMEL_CASE_BOUNDARY = /([a-z0-9])([A-Z])/g;
const HYPHENS = /-/g;

export const PRODUCT_NOUN: CountNoun = { one: "product", other: "products" };
export const CATEGORY_NOUN: CountNoun = { one: "category", other: "categories" };

export const PRODUCT_STATUS_LABELS: Readonly<Record<ProductStatus, string>> = {
  DRAFT: "Draft",
  ACTIVE: "Active",
  ARCHIVED: "Archived",
};

/** Blueprint for work in progress, green for on sale, muted ink for put away. */
export const PRODUCT_STATUS_TONES: Readonly<Record<ProductStatus, StatusTone>> = {
  DRAFT: "accent",
  ACTIVE: "positive",
  ARCHIVED: "neutral",
};

export const STOCK_LEVEL_LABELS: Readonly<Record<AdminStockLevel, string>> = {
  in: "In stock",
  low: "Low stock",
  out: "Out of stock",
};

/** Amber asks for a restock, the error tone says nothing can be sold. */
export const STOCK_LEVEL_TONES: Readonly<Record<AdminStockLevel, StatusTone>> = {
  in: "positive",
  low: "warning",
  out: "error",
};

/** A still of the product's pictures by its camera, as the contact sheet captions it. */
export const PICTURE_VIEW_LABELS: Readonly<Record<ProductImageView, string>> = {
  hero: "Front",
  angle: "Three-quarter",
  side: "Side",
  detail: "Detail",
};

export const PICTURES_STATE_LABELS: Readonly<Record<AdminPicturesState, string>> = {
  current: "Up to date",
  stale: "Out of date",
  incomplete: "Incomplete",
  none: "Not rendered",
  unavailable: "No 3D model",
};

/** Green when the store shows the product as it is, amber when it asks for a render, muted otherwise. */
export const PICTURES_STATE_TONES: Readonly<Record<AdminPicturesState, StatusTone>> = {
  current: "positive",
  stale: "warning",
  incomplete: "warning",
  none: "neutral",
  unavailable: "neutral",
};

/** "$349", or "$299–$349" when the variants sell at different prices. */
export function formatPriceRange(minPrice: Money, maxPrice: Money): string {
  return minPrice === maxPrice ? formatMoney(minPrice) : `${formatMoney(minPrice)}–${formatMoney(maxPrice)}`;
}

/** Cents as a person types them in a price box: "349" for whole amounts, "349.50" otherwise. */
export function moneyInputValue(cents: Money | null): string {
  if (cents === null) return "";
  return cents % CENTS_PER_UNIT === 0 ? String(cents / CENTS_PER_UNIT) : (cents / CENTS_PER_UNIT).toFixed(2);
}

/** "cupShape" → "Cup shape", "sport-hook" → "Sport hook": a descriptor token as a person reads it. */
export function humanizeToken(token: string): string {
  const words = token.replace(CAMEL_CASE_BOUNDARY, "$1 $2").replace(HYPHENS, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A shape parameter's value: a switch reads Yes or No, a choice reads as words, a count as a figure. */
export function formatParamValue(value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return typeof value === "number" ? String(value) : humanizeToken(value);
}
