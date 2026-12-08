/**
 * Inventory rows: healthy stock for most variants, and the low-stock, sold-out and backorder scenarios
 * of docs/CATALOG-PLAN.md, authored as `stockExceptions` on each product.
 */
import type { Prisma } from "@/generated/prisma/client";

import type { SeedStockException } from "../products/types";
import { seedId } from "../support/ids";
import type { Rng } from "../support/random";

import type { CatalogProduct, CatalogVariant } from "./catalog";

/** Units on the shelf for a variant without an exception. */
export const HEALTHY_STOCK = { min: 25, max: 80 } as const;

/** At or below this many units a variant shows as low stock (the schema default, written explicitly). */
export const LOW_STOCK_THRESHOLD = 5;

function matches(exception: SeedStockException, variant: CatalogVariant): boolean {
  return (
    exception.colorKey === variant.colorKey &&
    (exception.optionLabel === undefined || exception.optionLabel === variant.optionLabel)
  );
}

/** Every exception must hit at least one variant: a typo in a colour or option label would silently do nothing. */
function assertExceptionsMatch(product: CatalogProduct): void {
  for (const exception of product.seed.stockExceptions ?? []) {
    if (!product.variants.some((variant) => matches(exception, variant))) {
      const option = exception.optionLabel ? ` / ${exception.optionLabel}` : "";
      throw new Error(
        `Stock exception ${exception.colorKey}${option} of "${product.seed.slug}" matches no variant.`,
      );
    }
  }
}

export function buildInventoryRows(
  catalog: readonly CatalogProduct[],
  rng: Rng,
  now: Date,
): Prisma.InventoryCreateManyInput[] {
  return catalog.flatMap((product) => {
    assertExceptionsMatch(product);
    return product.variants.map((variant) => {
      const exception = product.seed.stockExceptions?.find((candidate) => matches(candidate, variant));
      // One stream per SKU: adding a variant to one product leaves every other product's stock unchanged.
      const quantity = exception?.quantity ?? rng.fork(variant.sku).int(HEALTHY_STOCK.min, HEALTHY_STOCK.max);
      return {
        id: seedId("inventory", variant.sku),
        variantId: variant.id,
        quantity,
        reserved: 0,
        lowStockThreshold: LOW_STOCK_THRESHOLD,
        allowBackorder: exception?.allowBackorder ?? false,
        updatedAt: now,
      };
    });
  });
}
