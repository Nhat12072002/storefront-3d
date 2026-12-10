/**
 * Replaces the contents of the database with a seed dataset, in one transaction: either the whole demo
 * is written or the database is left as it was.
 */
import type { Prisma, PrismaClient } from "@/generated/prisma/client";

import type { SeedDataset } from "../build/dataset";

/** Rows per INSERT: well under SQLite's limit on bound parameters for the widest table (Order). */
const BATCH_SIZE = 250;
/** Hashing is done before the transaction opens; writing a few thousand rows takes seconds, not minutes. */
const TRANSACTION_TIMEOUT_MS = 120_000;
const TRANSACTION_MAX_WAIT_MS = 30_000;

type Tx = Prisma.TransactionClient;

/**
 * Children before parents, so no delete trips a foreign key. Users go last: that also removes accounts
 * created by hand or by tests (sign-up probes) together with their sessions, carts and wishlists.
 */
async function wipe(tx: Tx): Promise<void> {
  await tx.orderEvent.deleteMany();
  await tx.payment.deleteMany();
  await tx.orderItem.deleteMany();
  await tx.order.deleteMany();
  await tx.review.deleteMany();
  await tx.wishlistItem.deleteMany();
  await tx.wishlist.deleteMany();
  await tx.cartItem.deleteMany();
  await tx.cart.deleteMany();
  await tx.contactMessage.deleteMany();
  await tx.newsletterSubscriber.deleteMany();
  await tx.inventory.deleteMany();
  await tx.productImage.deleteMany();
  await tx.collectionProduct.deleteMany();
  await tx.productVariant.deleteMany();
  await tx.product.deleteMany();
  await tx.collection.deleteMany();
  await tx.productCategory.deleteMany();
  await tx.brand.deleteMany();
  await tx.coupon.deleteMany();
  await tx.shippingMethod.deleteMany();
  await tx.session.deleteMany();
  await tx.passwordResetToken.deleteMany();
  await tx.address.deleteMany();
  await tx.user.deleteMany();
  // No relations. Cleared so a re-seed also lifts limits hit before it: a PostgreSQL test database is
  // re-seeded between runs rather than copied fresh, and a sign-in or tracking limit would carry over.
  await tx.rateLimitBucket.deleteMany();
}

async function inBatches<Row>(rows: readonly Row[], insert: (batch: Row[]) => Promise<unknown>): Promise<void> {
  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    await insert(rows.slice(start, start + BATCH_SIZE));
  }
}

/** Top-level categories first, so a child never points at a parent that is not there yet. */
function parentsFirst(rows: readonly Prisma.ProductCategoryCreateManyInput[]): Prisma.ProductCategoryCreateManyInput[] {
  return [...rows].sort((a, b) => Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)));
}

/** Parents before children: the reverse of the order in which wipe() deletes. */
async function insert(tx: Tx, data: SeedDataset): Promise<void> {
  await inBatches(data.users, (rows) => tx.user.createMany({ data: rows }));
  await inBatches(data.addresses, (rows) => tx.address.createMany({ data: rows }));
  await inBatches(data.brands, (rows) => tx.brand.createMany({ data: rows }));
  await inBatches(parentsFirst(data.categories), (rows) => tx.productCategory.createMany({ data: rows }));
  await inBatches(data.collections, (rows) => tx.collection.createMany({ data: rows }));
  await inBatches(data.shippingMethods, (rows) => tx.shippingMethod.createMany({ data: rows }));
  await inBatches(data.coupons, (rows) => tx.coupon.createMany({ data: rows }));
  await inBatches(data.products, (rows) => tx.product.createMany({ data: rows }));
  await inBatches(data.variants, (rows) => tx.productVariant.createMany({ data: rows }));
  await inBatches(data.inventory, (rows) => tx.inventory.createMany({ data: rows }));
  await inBatches(data.images, (rows) => tx.productImage.createMany({ data: rows }));
  await inBatches(data.collectionProducts, (rows) => tx.collectionProduct.createMany({ data: rows }));
  await inBatches(data.orders, (rows) => tx.order.createMany({ data: rows }));
  await inBatches(data.orderItems, (rows) => tx.orderItem.createMany({ data: rows }));
  await inBatches(data.orderEvents, (rows) => tx.orderEvent.createMany({ data: rows }));
  await inBatches(data.payments, (rows) => tx.payment.createMany({ data: rows }));
  await inBatches(data.reviews, (rows) => tx.review.createMany({ data: rows }));
  await inBatches(data.newsletterSubscribers, (rows) => tx.newsletterSubscriber.createMany({ data: rows }));
  await inBatches(data.contactMessages, (rows) => tx.contactMessage.createMany({ data: rows }));
}

export async function replaceDatabase(client: PrismaClient, dataset: SeedDataset): Promise<void> {
  await client.$transaction(
    async (tx) => {
      await wipe(tx);
      await insert(tx, dataset);
    },
    { timeout: TRANSACTION_TIMEOUT_MS, maxWait: TRANSACTION_MAX_WAIT_MS },
  );
}
