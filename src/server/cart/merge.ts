import "server-only";

import { getAvailability, MAX_QUANTITY_PER_LINE, type StockLevel } from "@/domain/inventory";
import { sumLines } from "@/domain/pricing";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

import { loadCartRow } from "./cart-rows";
import { checkCoupon, type CouponCheck } from "./coupons";
import { isUniqueConstraintViolation } from "./db-errors";
import { priceCartLine, toPricingLines } from "./lines";
import { clearVisitorToken, readVisitorToken, writeVisitorToken } from "./visitor-token";

const mergeCartSelect = {
  id: true,
  token: true,
  userId: true,
  couponCode: true,
  items: {
    select: {
      variantId: true,
      quantity: true,
      variant: {
        select: {
          inventory: { select: { quantity: true, reserved: true, lowStockThreshold: true, allowBackorder: true } },
        },
      },
    },
  },
} satisfies Prisma.CartSelect;

type MergeCart = Prisma.CartGetPayload<{ select: typeof mergeCartSelect }>;

/**
 * Summed quantities still respect stock and the per-line cap. A sold-out line keeps its units, so the
 * cart shows it as sold out instead of silently dropping it.
 */
function mergedQuantity(total: number, stock: StockLevel | null): number {
  const { available } = getAvailability(stock);
  return Math.min(total, available > 0 ? available : MAX_QUANTITY_PER_LINE);
}

/**
 * Keep the first candidate code that applies to the merged cart; else the first that may apply later
 * (minimum spend not reached yet); else none.
 */
async function keepValidCoupon(
  cartId: string,
  candidates: ReadonlyArray<string | null>,
  userId: string,
): Promise<void> {
  const codes = [...new Set(candidates.filter((code): code is string => code !== null))];
  if (codes.length === 0) return;
  const [row, user] = await Promise.all([
    loadCartRow(cartId),
    db.user.findUnique({ where: { id: userId }, select: { email: true } }),
  ]);
  const { subtotal } = sumLines(toPricingLines((row?.items ?? []).map(priceCartLine)));
  const context = { subtotal, now: new Date(), email: user?.email ?? null };
  const checks = await Promise.all(codes.map((code) => checkCoupon(code, context)));
  const keep =
    checks.find((check) => check.kind === "applied") ??
    checks.find((check) => check.kind === "rejected" && !check.isPermanent);
  await db.cart.updateMany({ where: { id: cartId }, data: { couponCode: storedCode(keep) } });
}

function storedCode(check: CouponCheck | undefined): string | null {
  if (check?.kind === "applied") return check.coupon.code;
  return check?.kind === "rejected" ? check.code : null;
}

async function mergeCarts(guest: MergeCart, owned: MergeCart, userId: string): Promise<void> {
  const ownedQuantities = new Map(owned.items.map((item) => [item.variantId, item.quantity]));
  await db.$transaction(async (tx) => {
    for (const item of guest.items) {
      const total = (ownedQuantities.get(item.variantId) ?? 0) + item.quantity;
      const quantity = mergedQuantity(total, item.variant.inventory);
      await tx.cartItem.upsert({
        where: { cartId_variantId: { cartId: owned.id, variantId: item.variantId } },
        create: { cartId: owned.id, variantId: item.variantId, quantity },
        update: { quantity },
      });
    }
    await tx.cart.deleteMany({ where: { id: guest.id, userId: null } });
  });
  await writeVisitorToken("cart", owned.token);
  await keepValidCoupon(owned.id, [guest.couponCode, owned.couponCode], userId);
}

/** The account has no cart yet: the guest cart simply becomes it (the cookie already points at it). */
async function adoptGuestCart(guest: MergeCart, userId: string): Promise<void> {
  try {
    await db.cart.updateMany({ where: { id: guest.id, userId: null }, data: { userId } });
  } catch (error) {
    if (!isUniqueConstraintViolation(error)) throw error;
    // A parallel request gave the account a cart in the meantime: merge into that one instead.
    const owned = await db.cart.findUnique({ where: { userId }, select: mergeCartSelect });
    if (owned) return mergeCarts(guest, owned, userId);
    throw error;
  }
  await keepValidCoupon(guest.id, [guest.couponCode], userId);
}

/**
 * Merge this browser's guest cart into the account's cart.
 *
 * Contract for the auth actions: call it in sign-in and sign-up right after `createSession(userId)`,
 * while the guest cookies still exist. It never throws for a missing or foreign cart.
 * - No guest cart: the cookie is pointed at the account's cart (or removed when it pointed at another
 *   account's cart).
 * - No account cart: the guest cart becomes the account's cart.
 * - Both: quantities of the same variant are summed and fitted to stock and the per-line cap, the guest
 *   cart is deleted, the cookie points at the account's cart, and the first code that still applies is
 *   kept (the guest's first, then the account's).
 */
export async function mergeGuestCartIntoUser(userId: string): Promise<void> {
  const token = await readVisitorToken("cart");
  const [guest, owned] = await Promise.all([
    token ? db.cart.findUnique({ where: { token }, select: mergeCartSelect }) : null,
    db.cart.findUnique({ where: { userId }, select: mergeCartSelect }),
  ]);
  if (guest && guest.userId === null) {
    return owned ? mergeCarts(guest, owned, userId) : adoptGuestCart(guest, userId);
  }
  if (owned) return writeVisitorToken("cart", owned.token);
  if (guest) await clearVisitorToken("cart");
}
