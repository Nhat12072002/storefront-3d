import "server-only";

import { randomInt } from "node:crypto";

import { getEffectivePrice } from "@/domain/catalog/pricing";
import { checkQuantity, describeQuantityProblem } from "@/domain/inventory";
import { generateOrderNumber, STATUS_EVENT_MESSAGES } from "@/domain/orders";
import { resolveShippingPrice, shipsTo } from "@/domain/shipping";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, PaymentStatus, ProductStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { PaymentProviderKind } from "@/lib/payments";
import {
  checkCoupon,
  findCoupon,
  isRetryableTransactionError,
  isUniqueConstraintViolation,
  pickVariantImage,
  shippingMethodSelect,
  toShippingMethodRecord,
} from "@/server/cart";
import { compareLockOrder, lockRowsForUpdate } from "@/server/db/dialect";
import type { ActionErrorCode } from "@/types/action";

import type { OrderDraft, OrderDraftLine } from "./order-draft";

/** A reason the order was refused inside the transaction; everything it wrote is rolled back. */
export class CheckoutRejection extends Error {
  constructor(
    readonly code: ActionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "CheckoutRejection";
  }
}

export interface CreatedOrder {
  id: string;
  number: string;
  paymentId: string;
}

/** Order number collisions, write conflicts and deadlocks are retried, with a fresh number. */
const MAX_ORDER_ATTEMPTS = 3;
/** Concurrent checkouts queue for the rows they share (SQLite: for its single writer); give them time. */
const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

const variantCheckSelect = {
  price: true,
  compareAtPrice: true,
  product: { select: { status: true, basePrice: true, compareAtPrice: true } },
  inventory: { select: { quantity: true, reserved: true, lowStockThreshold: true, allowBackorder: true } },
} satisfies Prisma.ProductVariantSelect;

/**
 * Re-check one line against the stored variant and take its units off the shelf. The decrement is
 * conditional (compare-and-swap on the stock that was read), so two checkouts can never sell the same
 * last unit, even from two server processes: on PostgreSQL the second UPDATE waits for the first and
 * re-checks its condition against the committed row.
 */
async function takeStock(tx: Prisma.TransactionClient, line: OrderDraftLine): Promise<void> {
  const variant = await tx.productVariant.findUnique({ where: { id: line.variantId }, select: variantCheckSelect });
  if (!variant || variant.product.status !== ProductStatus.ACTIVE) {
    throw new CheckoutRejection("OUT_OF_STOCK", `${line.itemName} is no longer sold. Remove it from your cart.`);
  }
  if (getEffectivePrice(variant, variant.product).price !== line.unitPrice) {
    throw new CheckoutRejection("CONFLICT", `The price of ${line.itemName} changed. Check your cart and try again.`);
  }
  const stock = variant.inventory;
  const check = checkQuantity(line.quantity, stock);
  if (!stock || check.kind !== "ok") {
    const problem =
      check.kind === "ok" ? `${line.itemName} is sold out.` : describeQuantityProblem(check, line.itemName);
    throw new CheckoutRejection("OUT_OF_STOCK", `${problem} Your cart was updated.`);
  }
  const taken = await tx.inventory.updateMany({
    where: stock.allowBackorder
      ? { variantId: line.variantId, allowBackorder: true }
      : { variantId: line.variantId, reserved: stock.reserved, quantity: { gte: stock.reserved + line.quantity } },
    data: { quantity: { decrement: line.quantity } },
  });
  if (taken.count === 0) {
    throw new CheckoutRejection("OUT_OF_STOCK", `${line.itemName} sold out while you were checking out.`);
  }
}

/** The sale counts towards best sellers: one increment per product, in id order (see writeOrder). */
async function countSales(tx: Prisma.TransactionClient, lines: readonly OrderDraftLine[]): Promise<void> {
  const units = new Map<string, number>();
  for (const line of lines) units.set(line.productId, (units.get(line.productId) ?? 0) + line.quantity);
  for (const productId of [...units.keys()].sort(compareLockOrder)) {
    await tx.product.updateMany({ where: { id: productId }, data: { salesCount: { increment: units.get(productId) } } });
  }
}

const variantImageSelect = {
  id: true,
  colorKey: true,
  product: {
    select: { images: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { url: true, colorKey: true } } },
  },
} satisfies Prisma.ProductVariantSelect;

/**
 * The picture each line's item keeps, by variant id, read again once countSales holds the products.
 * The cart's picture was read before the transaction: a pictures save that committed since then has
 * replaced it and deleted its file, so an item that kept it would show a missing picture in the order
 * history. A save waits for the product too (savePictures locks it first), so the pictures read here
 * stay the product's until this order is committed, and the save after it keeps their files, because
 * an order now shows them.
 */
async function readLineImages(tx: Prisma.TransactionClient, lines: readonly OrderDraftLine[]): Promise<Map<string, string | null>> {
  const variants = await tx.productVariant.findMany({
    where: { id: { in: lines.map((line) => line.variantId) } },
    select: variantImageSelect,
  });
  return new Map(variants.map((variant) => [variant.id, pickVariantImage(variant)]));
}

/**
 * Re-evaluate the code inside the transaction and count the redemption against its usage limit. The
 * coupon row is locked first: a second checkout with the same code waits there until this one ends,
 * then counts this one's order among the email's earlier uses, so a per-customer limit holds on
 * PostgreSQL too (the total limit is also guarded by the conditional increment below).
 */
async function redeemCoupon(tx: Prisma.TransactionClient, draft: OrderDraft): Promise<string | null> {
  if (!draft.coupon) return null;
  const stored = await findCoupon(draft.coupon.code, tx);
  if (stored) await lockRowsForUpdate(tx, "Coupon", [stored.id]);
  const context = { subtotal: draft.subtotal, now: new Date(), email: draft.email };
  const check = await checkCoupon(draft.coupon.code, context, tx);
  if (check.kind === "rejected") throw new CheckoutRejection("COUPON_INVALID", check.message);
  if (check.kind !== "applied" || check.discount !== draft.coupon.discount) {
    const message = `The discount of ${draft.coupon.code} changed. Check your cart and try again.`;
    throw new CheckoutRejection("CONFLICT", message);
  }
  const { id, usageLimit } = check.coupon;
  const redeemed = await tx.coupon.updateMany({
    where: usageLimit === null ? { id } : { id, usageCount: { lt: usageLimit } },
    data: { usageCount: { increment: 1 } },
  });
  if (redeemed.count === 0) {
    throw new CheckoutRejection("COUPON_INVALID", `${draft.coupon.code} has been used as often as it can be.`);
  }
  return id;
}

/**
 * The cart priced shipping from a cached method list; the method is read again here, uncached, so an
 * edited price or a method that was switched off can never slip into an order.
 */
async function checkShipping(tx: Prisma.TransactionClient, draft: OrderDraft): Promise<void> {
  const row = await tx.shippingMethod.findUnique({
    where: { id: draft.shippingMethod.id },
    select: shippingMethodSelect,
  });
  if (!row || !row.isActive) {
    const message = `${draft.shippingMethod.name} is no longer available. Choose another method.`;
    throw new CheckoutRejection("CONFLICT", message);
  }
  const method = toShippingMethodRecord(row);
  const price = resolveShippingPrice(method, {
    discountedSubtotal: draft.subtotal - draft.discountTotal,
    hasFreeShippingCoupon: draft.coupon?.isFreeShipping ?? false,
  });
  if (!shipsTo(method.countries, draft.destinationCountry) || price !== draft.shippingTotal) {
    throw new CheckoutRejection("CONFLICT", "The shipping price changed. Check it and place the order again.");
  }
}

function toOrderItem(line: OrderDraftLine, imageUrl: string | null) {
  return {
    variantId: line.variantId,
    productId: line.productId,
    productSlug: line.productSlug,
    productName: line.productName,
    variantName: line.variantName,
    sku: line.sku,
    imageUrl,
    unitPrice: line.unitPrice,
    quantity: line.quantity,
    lineTotal: line.lineTotal,
  } satisfies Prisma.OrderItemUncheckedCreateWithoutOrderInput;
}

interface OrderIdentity {
  number: string;
  couponId: string | null;
  provider: PaymentProviderKind;
  /** The picture each item keeps, by variant id (see readLineImages). */
  imageByVariant: ReadonlyMap<string, string | null>;
}

function orderData(draft: OrderDraft, { number, couponId, provider, imageByVariant }: OrderIdentity) {
  return {
    number,
    userId: draft.userId,
    email: draft.email,
    phone: draft.phone,
    status: OrderStatus.PENDING,
    paymentStatus: PaymentStatus.PENDING,
    currency: draft.currency,
    subtotal: draft.subtotal,
    discountTotal: draft.discountTotal,
    shippingTotal: draft.shippingTotal,
    taxTotal: draft.taxTotal,
    grandTotal: draft.grandTotal,
    couponId,
    couponCode: draft.coupon?.code ?? null,
    shippingMethodId: draft.shippingMethod.id,
    shippingMethodName: draft.shippingMethod.name,
    shippingAddress: draft.shippingAddress,
    billingAddress: draft.billingAddress,
    customerNote: draft.customerNote,
    items: { create: draft.lines.map((line) => toOrderItem(line, imageByVariant.get(line.variantId) ?? null)) },
    events: {
      create: { type: "created", message: STATUS_EVENT_MESSAGES.PENDING, toStatus: OrderStatus.PENDING },
    },
    payments: {
      create: { provider, status: PaymentStatus.PENDING, amount: draft.grandTotal, currency: draft.currency },
    },
  } satisfies Prisma.OrderUncheckedCreateInput;
}

/**
 * Every transaction that writes stock, sales counts or coupon uses takes those rows in one order:
 * inventory by variant id, then products by id, then the coupon. Order cancellations (restoreStock) and
 * product sheet stock edits (writeStock) take theirs in the same order. Concurrent checkouts on
 * PostgreSQL then queue for a row instead of deadlocking on two; a deadlock that still happens is
 * retried by createOrder.
 */
async function writeOrder(
  tx: Prisma.TransactionClient,
  draft: OrderDraft,
  provider: PaymentProviderKind,
): Promise<CreatedOrder> {
  const lines = [...draft.lines].sort((a, b) => compareLockOrder(a.variantId, b.variantId));
  for (const line of lines) await takeStock(tx, line);
  await countSales(tx, lines);
  const imageByVariant = await readLineImages(tx, lines);
  const couponId = await redeemCoupon(tx, draft);
  await checkShipping(tx, draft);
  const order = await tx.order.create({
    data: orderData(draft, { number: generateOrderNumber(randomInt), couponId, provider, imageByVariant }),
    select: { id: true, number: true, payments: { select: { id: true } } },
  });
  const payment = order.payments[0];
  if (!payment) throw new Error(`Order ${order.number} was created without its payment.`);
  return { id: order.id, number: order.number, paymentId: payment.id };
}

/**
 * Create the order, its items, its first timeline event and its pending payment in one transaction,
 * taking the stock and counting the coupon redemption. Throws `CheckoutRejection` for reasons the
 * shopper can act on; nothing is written then.
 */
export async function createOrder(draft: OrderDraft, provider: PaymentProviderKind): Promise<CreatedOrder> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await db.$transaction((tx) => writeOrder(tx, draft, provider), TRANSACTION_OPTIONS);
    } catch (error) {
      const isRetryable = isUniqueConstraintViolation(error) || isRetryableTransactionError(error);
      if (!isRetryable || attempt >= MAX_ORDER_ATTEMPTS) throw error;
    }
  }
}
