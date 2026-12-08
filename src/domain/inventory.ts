/**
 * Stock rules. Pure functions: no I/O, no clock.
 *
 * `Inventory.quantity` is the number of units on the shelf. Orders subtract from it the moment they
 * are placed (paid or not) and add it back when they are cancelled before shipping.
 * `Inventory.reserved` counts units held outside checkout (for example by an admin); checkout never
 * writes it, but it is subtracted everywhere so the cart and the catalog (src/domain/catalog/stock.ts)
 * agree on what can be sold.
 * A variant that allows backorders can go below zero: a negative quantity is the number of units
 * owed to customers, and it is absorbed automatically when the variant is restocked.
 */
import { POLICIES } from "@/config/store";
import type { CartLineIssue } from "@/types/cart";
import type { StockStatus } from "@/types/catalog";

/** The stock facts of one variant, as stored in the Inventory table. */
export interface StockLevel {
  quantity: number;
  reserved: number;
  allowBackorder: boolean;
  lowStockThreshold: number;
}

export interface Availability {
  status: StockStatus;
  /** Units one cart line may hold right now: stock, capped by the per-line policy. Never negative. */
  available: number;
}

/** Maximum units of one variant in a single cart line. */
export const MAX_QUANTITY_PER_LINE: number = POLICIES.maxQuantityPerLine;

const SOLD_OUT: Availability = { status: "out_of_stock", available: 0 };

/** Units that can be sold from the shelf: on hand minus reserved. Negative when backorders are owed. */
export function sellableUnits(stock: StockLevel): number {
  return stock.quantity - stock.reserved;
}

/** What the shopper can buy. A variant without an inventory row has never been stocked. */
export function getAvailability(stock: StockLevel | null | undefined): Availability {
  if (!stock) return SOLD_OUT;
  const sellable = sellableUnits(stock);
  if (sellable <= 0) {
    return stock.allowBackorder ? { status: "backorder", available: MAX_QUANTITY_PER_LINE } : SOLD_OUT;
  }
  return {
    status: sellable <= stock.lowStockThreshold ? "low_stock" : "in_stock",
    available: stock.allowBackorder ? MAX_QUANTITY_PER_LINE : Math.min(sellable, MAX_QUANTITY_PER_LINE),
  };
}

export interface ClampedQuantity {
  quantity: number;
  /** True when the requested quantity had to be lowered. */
  wasReduced: boolean;
}

/** Fit a requested quantity into what one cart line may hold. Fractions are rounded down. */
export function clampQuantity(requested: number, availability: Availability): ClampedQuantity {
  const wanted = Number.isFinite(requested) ? Math.max(0, Math.floor(requested)) : 0;
  const quantity = Math.min(wanted, availability.available);
  return { quantity, wasReduced: quantity < wanted };
}

/** Why a requested line quantity cannot be honoured, with the number that can. */
export type QuantityCheck =
  | { kind: "ok" }
  | { kind: "sold_out" }
  /** Stock is the limit: only `available` units are left. */
  | { kind: "insufficient_stock"; available: number }
  /** Stock would allow more, but the per-line policy does not. */
  | { kind: "over_line_limit"; available: number };

/** Check the total quantity a cart line would hold against stock and the per-line cap. */
export function checkQuantity(requested: number, stock: StockLevel | null | undefined): QuantityCheck {
  const availability = getAvailability(stock);
  if (requested <= availability.available) return { kind: "ok" };
  if (!stock || availability.available === 0) return { kind: "sold_out" };
  const isStockTheLimit = !stock.allowBackorder && sellableUnits(stock) <= MAX_QUANTITY_PER_LINE;
  return isStockTheLimit
    ? { kind: "insufficient_stock", available: availability.available }
    : { kind: "over_line_limit", available: availability.available };
}

/** Shopper-facing sentence for a failed quantity check. `itemName` is the product and variant name. */
export function describeQuantityProblem(
  check: Exclude<QuantityCheck, { kind: "ok" }>,
  itemName: string,
  quantityAlreadyInCart = 0,
): string {
  if (check.kind === "sold_out") return `${itemName} is sold out.`;
  const inCart = quantityAlreadyInCart > 0 ? ` Your cart already has ${quantityAlreadyInCart}.` : "";
  if (check.kind === "over_line_limit") {
    return `You can buy up to ${check.available} of ${itemName} in one order.${inCart}`;
  }
  return `Only ${check.available} of ${itemName} ${check.available === 1 ? "is" : "are"} available.${inCart}`;
}

/** The facts a stored cart line is checked against. */
export interface LineCheckInput {
  /** The product is published (ACTIVE). */
  isProductActive: boolean;
  stock: StockLevel | null | undefined;
  /** Quantity stored on the cart line. */
  quantity: number;
}

export interface ReconciledLine {
  /** Units that can be bought now: the stored quantity, lowered to what is available. */
  quantity: number;
  availability: Availability;
  issues: CartLineIssue[];
  /** False when the line is left out of the totals (sold out or unpublished). */
  isPurchasable: boolean;
}

/**
 * Re-validate a stored cart line against the product's current status and stock. Never throws:
 * a stale line is flagged and, where possible, lowered to what can still be bought.
 * An unpublished or sold-out line keeps its stored quantity so the shopper sees what they had.
 */
export function reconcileLine(input: LineCheckInput): ReconciledLine {
  if (!input.isProductActive) {
    return { quantity: input.quantity, availability: SOLD_OUT, issues: ["unavailable"], isPurchasable: false };
  }
  const availability = getAvailability(input.stock);
  if (availability.available === 0) {
    return { quantity: input.quantity, availability, issues: ["out_of_stock"], isPurchasable: false };
  }
  const clamped = clampQuantity(input.quantity, availability);
  return {
    quantity: clamped.quantity,
    availability,
    issues: clamped.wasReduced ? ["quantity_reduced"] : [],
    isPurchasable: clamped.quantity > 0,
  };
}
