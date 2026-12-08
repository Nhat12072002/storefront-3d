import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import { getCart } from "@/server/cart";
import {
  getWishlist,
  mergeGuestWishlistIntoUser,
  moveWishlistItemToCart,
  removeWishlistItem,
  toggleWishlistItem,
} from "@/server/wishlist";
import type { ActionResult } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { createCommerceFixture, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";

function unwrap<T>(result: ActionResult<T>): T {
  if (!result.ok) throw new Error(`Expected success, got ${result.error.code}: ${result.error.message}`);
  return result.data;
}

describe.skipIf(!hasSeededDatabase)("wishlist service", () => {
  let fixture: CommerceFixture;

  beforeAll(async () => {
    fixture = await createCommerceFixture();
  });

  afterAll(async () => {
    await fixture.destroy();
  });

  it("saves a product for a guest, then removes it on the second toggle", async () => {
    const jar = new CookieJar();
    const productId = fixture.products.plenty.id;
    const saved = unwrap(await runInRequest(jar, () => toggleWishlistItem(null, { productId })));
    expect(saved.productIds).toEqual([productId]);
    expect(saved.items[0]?.product.slug).toBe(fixture.products.plenty.slug);
    expect(jar.has(COOKIE_NAMES.wishlist)).toBe(true);

    expect((await runInRequest(jar, () => getWishlist())).productIds).toEqual([productId]);
    const removed = unwrap(await runInRequest(jar, () => toggleWishlistItem(null, { productId })));
    expect(removed.productIds).toEqual([]);
  });

  it("refuses a colourway that belongs to another product", async () => {
    const jar = new CookieJar();
    const result = await runInRequest(jar, () =>
      toggleWishlistItem(null, {
        productId: fixture.products.plenty.id,
        variantId: fixture.products.sized.variantIds[0],
      }),
    );
    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  it("removes a saved product and treats a second removal as done", async () => {
    const jar = new CookieJar();
    const productId = fixture.products.scarce.id;
    await runInRequest(jar, () => toggleWishlistItem(null, { productId }));
    expect(unwrap(await runInRequest(jar, () => removeWishlistItem(null, { productId }))).productIds).toEqual([]);
    expect((await runInRequest(jar, () => removeWishlistItem(null, { productId }))).ok).toBe(true);
  });

  it("moves a product with a single choice to the cart", async () => {
    const jar = new CookieJar();
    const productId = fixture.products.plenty.id;
    const variantId = fixture.products.plenty.variantIds[1];
    await runInRequest(jar, () => toggleWishlistItem(null, { productId, variantId }));

    const moved = unwrap(await runInRequest(jar, () => moveWishlistItemToCart(null, { productId })));
    expect(moved.productIds).toEqual([]);
    expect(moved.cart.lines).toHaveLength(1);
    // The colourway saved with the item is the one added.
    expect(moved.cart.lines[0]?.variantId).toBe(variantId);
    expect((await runInRequest(jar, () => getCart())).lines).toHaveLength(1);
  });

  it("asks for a size before moving a product that has several, and keeps sold-out items saved", async () => {
    const jar = new CookieJar();
    const sized = fixture.products.sized;
    await runInRequest(jar, () => toggleWishlistItem(null, { productId: sized.id }));
    const unchosen = await runInRequest(jar, () => moveWishlistItemToCart(null, { productId: sized.id }));
    expect(unchosen).toMatchObject({
      ok: false,
      error: { code: "VALIDATION", fieldErrors: { variantId: expect.any(Array) } },
    });

    const chosen = await runInRequest(jar, () =>
      moveWishlistItemToCart(null, { productId: sized.id, variantId: sized.variantIds[1] }),
    );
    expect(unwrap(chosen).cart.lines[0]?.variantId).toBe(sized.variantIds[1]);

    const soldOut = fixture.products.soldOut;
    await runInRequest(jar, () => toggleWishlistItem(null, { productId: soldOut.id }));
    const refused = await runInRequest(jar, () => moveWishlistItemToCart(null, { productId: soldOut.id }));
    expect(refused).toMatchObject({ ok: false, error: { code: "OUT_OF_STOCK" } });
    expect((await runInRequest(jar, () => getWishlist())).productIds).toContain(soldOut.id);
  });

  it("merges a guest wishlist into the account's wishlist on sign-in", async () => {
    const user = await fixture.createCustomer("wishlist-merge");
    const accountJar = new CookieJar();
    await runInRequest(accountJar, () => toggleWishlistItem(user, { productId: fixture.products.scarce.id }));

    const guestJar = new CookieJar();
    await runInRequest(guestJar, () => toggleWishlistItem(null, { productId: fixture.products.scarce.id }));
    await runInRequest(guestJar, () => toggleWishlistItem(null, { productId: fixture.products.backorder.id }));
    const guestToken = guestJar.get(COOKIE_NAMES.wishlist)?.value ?? "";

    await runInRequest(guestJar, () => mergeGuestWishlistIntoUser(user.id));

    const merged = await db.wishlist.findUniqueOrThrow({
      where: { userId: user.id },
      select: { token: true, items: { select: { productId: true } } },
    });
    expect(merged.items.map((item) => item.productId).sort()).toEqual(
      [fixture.products.scarce.id, fixture.products.backorder.id].sort(),
    );
    expect(await db.wishlist.findUnique({ where: { token: guestToken } })).toBeNull();
    expect(guestJar.get(COOKIE_NAMES.wishlist)?.value).toBe(merged.token);
  });
});
