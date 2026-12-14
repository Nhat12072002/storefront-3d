import "server-only";

import { io } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import type { ProductSheetInput } from "@/lib/validation/admin/catalog";
import { isValidEntityId } from "@/lib/validation/review";
import { compareLockOrder } from "@/server/db/dialect";
import { fail, ok, type ActionError, type ActionResult } from "@/types/action";

import { isStoreVisible, productWriteTags, TRANSACTION_OPTIONS } from "./shared";
import type { CatalogWrite } from "./types";

/*
 * Units on the shelf, as staff count them: the stock rows of the product sheet, and the stock form of
 * a role that may count stock and change nothing else on the sheet (Warehouse). Both write through
 * writeStock, so a count an order changed meanwhile stops either save the same way.
 */

const PRODUCT_MISSING_MESSAGE = "This product no longer exists.";
const STALE_ROWS_MESSAGE = "This product's variants changed while you were counting. Reload the page and count again.";

/** One variant's count as a form posts it: the new count and the one the form was drawn with. */
export type StockRow = Pick<ProductSheetInput["variants"][number], "id" | "stock" | "stockWas">;

/** The stock of a variant moved (an order came in) between drawing the form and saving it. */
export class StaleStockError extends Error {
  constructor(
    /** The row's place in the form, which names its field ("variants.2.stock"). */
    readonly index: number,
    /** The count as it is now. */
    readonly quantity: number,
  ) {
    super("Stock changed while the form was open");
  }
}

/** The refusal a stale count becomes: CONFLICT, with the count as it is now under the row's field. */
export function staleStockRefusal(error: StaleStockError): { ok: false; error: ActionError } {
  return fail("CONFLICT", "Stock changed while you were editing.", {
    [`variants.${error.index}.stock`]: [
      `An order changed this to ${error.quantity} while you were editing. Check the count and save again.`,
    ],
  });
}

/**
 * Units on the shelf, written only where the form changed them and only if they are still what the
 * form was drawn with: a checkout that took units in between makes the save stop rather than
 * silently overwrite the count. Rows are written in variant id order, as checkout takes them (see
 * writeOrder in src/server/checkout/order-transaction.ts), so a save and a checkout never deadlock.
 */
export async function writeStock(tx: Prisma.TransactionClient, rows: readonly StockRow[]): Promise<void> {
  const inLockOrder = [...rows.entries()].sort(([, a], [, b]) => compareLockOrder(a.id, b.id));
  for (const [index, row] of inLockOrder) {
    if (row.stock === row.stockWas) continue;
    const written = await tx.inventory.updateMany({
      where: { variantId: row.id, quantity: row.stockWas },
      data: { quantity: row.stock },
    });
    if (written.count === 1) continue;
    const inventory = await tx.inventory.findUnique({ where: { variantId: row.id }, select: { quantity: true } });
    if (!inventory && row.stockWas === 0) {
      await tx.inventory.create({ data: { variantId: row.id, quantity: row.stock } });
      continue;
    }
    throw new StaleStockError(index, inventory?.quantity ?? 0);
  }
}

const stockProductSelect = {
  name: true,
  slug: true,
  status: true,
  variants: { select: { id: true } },
} satisfies Prisma.ProductSelect;

/**
 * Save the stock form: each posted variant's units on the shelf, and nothing else of the product.
 * Every row must be one of the product's variants, once (else CONFLICT: the form is out of date); a
 * count an order changed meanwhile is refused as the sheet refuses it. A change the store shows
 * expires the same tags a sheet save does.
 */
export async function saveProductStock(productId: string, rows: readonly StockRow[]): Promise<ActionResult<CatalogWrite>> {
  const auth = await authorize("products.stock");
  if (!auth.ok) return auth;
  if (!isValidEntityId(productId)) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  await io();
  const product = await db.product.findUnique({ where: { id: productId }, select: stockProductSelect });
  if (!product) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  const ownIds = new Set(product.variants.map((variant) => variant.id));
  const postedIds = new Set(rows.map((row) => row.id));
  if (postedIds.size !== rows.length || rows.some((row) => !ownIds.has(row.id))) return fail("CONFLICT", STALE_ROWS_MESSAGE);

  const changed = rows.filter((row) => row.stock !== row.stockWas);
  if (changed.length === 0) return ok({ data: undefined, expiredTags: [] }, `The stock of ${product.name} is as it was: no count changed.`);
  try {
    await db.$transaction((tx) => writeStock(tx, rows), TRANSACTION_OPTIONS);
  } catch (error) {
    if (error instanceof StaleStockError) return staleStockRefusal(error);
    throw error;
  }

  const isVisible = isStoreVisible({ status: product.status, variantCount: product.variants.length });
  const expiredTags = productWriteTags({ slugs: [product.slug], wasVisible: isVisible, isVisible });
  return ok({ data: undefined, expiredTags }, `The stock of ${product.name} is saved.`);
}
