/**
 * Stock rules. Pure functions shared by the catalog mappers, the listing filters and anything else
 * that has to say whether a variant can be bought.
 */
import type { StockStatus } from "@/types/catalog";

/** Stock figures of one variant, as stored on its Inventory row. */
export interface InventoryLevel {
  quantity: number;
  /** Units held by unpaid orders. */
  reserved: number;
  lowStockThreshold: number;
  allowBackorder: boolean;
}

export interface VariantStock {
  status: StockStatus;
  /** Units that can be added to a cart right now (never negative). */
  available: number;
}

/** Best first: the product-level status is the first of these that any variant has. */
const STOCK_STATUS_PREFERENCE: readonly StockStatus[] = ["in_stock", "low_stock", "backorder", "out_of_stock"];

/** Units that can be sold right now: on-hand quantity minus reserved units, never negative. */
export function getAvailableUnits(level: InventoryLevel): number {
  return Math.max(0, level.quantity - level.reserved);
}

/** A variant without an inventory row has never been stocked, so it counts as sold out. */
export function getVariantStock(level: InventoryLevel | null | undefined): VariantStock {
  if (!level) return { status: "out_of_stock", available: 0 };
  const available = getAvailableUnits(level);
  if (available === 0) {
    return { status: level.allowBackorder ? "backorder" : "out_of_stock", available };
  }
  return { status: available <= level.lowStockThreshold ? "low_stock" : "in_stock", available };
}

export function getStockStatus(level: InventoryLevel | null | undefined): StockStatus {
  return getVariantStock(level).status;
}

/** Product-level status: the best status among its variants; a product without variants is sold out. */
export function getBestStockStatus(statuses: readonly StockStatus[]): StockStatus {
  return STOCK_STATUS_PREFERENCE.find((candidate) => statuses.includes(candidate)) ?? "out_of_stock";
}

/** Backorder counts as purchasable: the order is accepted and ships when stock arrives. */
export function isPurchasable(status: StockStatus): boolean {
  return status !== "out_of_stock";
}

/**
 * Units are on the shelf right now. Backorder is purchasable but not in stock: it ships later, so the
 * listing's "In stock" filter leaves it out.
 */
export function isInStock(status: StockStatus): boolean {
  return status === "in_stock" || status === "low_stock";
}
