/**
 * How the admin catalogue words its states and figures. Pure, safe on the server and the client.
 */
import type { CountNoun, StatusTone } from "@/components/admin/kit";
import type { ProductStatus } from "@/generated/prisma/enums";
import { formatMoney, type Money } from "@/lib/money";
import type { AdminStockLevel } from "@/server/admin/catalog/types";

const CENTS_PER_UNIT = 100;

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

/** "$349", or "$299–$349" when the variants sell at different prices. */
export function formatPriceRange(minPrice: Money, maxPrice: Money): string {
  return minPrice === maxPrice ? formatMoney(minPrice) : `${formatMoney(minPrice)}–${formatMoney(maxPrice)}`;
}

/** Cents as a person types them in a price box: "349" for whole amounts, "349.50" otherwise. */
export function moneyInputValue(cents: Money | null): string {
  if (cents === null) return "";
  return cents % CENTS_PER_UNIT === 0 ? String(cents / CENTS_PER_UNIT) : (cents / CENTS_PER_UNIT).toFixed(2);
}
