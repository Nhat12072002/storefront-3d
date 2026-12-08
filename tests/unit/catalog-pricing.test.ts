import { describe, expect, it } from "vitest";

import { getEffectivePrice, summarizePrices } from "@/domain/catalog/pricing";

const product = { basePrice: 44_900, compareAtPrice: null };
const productOnSale = { basePrice: 24_900, compareAtPrice: 29_900 };

describe("getEffectivePrice", () => {
  it("falls back to the product price when the variant has no override", () => {
    expect(getEffectivePrice({ price: null, compareAtPrice: null }, product)).toEqual({
      price: 44_900,
      compareAtPrice: null,
    });
  });

  it("uses the variant override", () => {
    expect(getEffectivePrice({ price: 89_900, compareAtPrice: null }, product)).toEqual({
      price: 89_900,
      compareAtPrice: null,
    });
  });

  it("inherits the product compare-at price", () => {
    expect(getEffectivePrice({ price: null, compareAtPrice: null }, productOnSale)).toEqual({
      price: 24_900,
      compareAtPrice: 29_900,
    });
  });

  it("drops a compare-at price that is not above the charged price", () => {
    expect(getEffectivePrice({ price: 29_900, compareAtPrice: null }, productOnSale)).toEqual({
      price: 29_900,
      compareAtPrice: null,
    });
    expect(getEffectivePrice({ price: 31_000, compareAtPrice: null }, productOnSale).compareAtPrice).toBeNull();
  });

  it("prefers the variant compare-at price over the product one", () => {
    expect(getEffectivePrice({ price: null, compareAtPrice: 27_900 }, productOnSale)).toEqual({
      price: 24_900,
      compareAtPrice: 27_900,
    });
  });
});

describe("summarizePrices", () => {
  it("returns null without prices", () => {
    expect(summarizePrices([])).toBeNull();
  });

  it("summarises one price without a range", () => {
    expect(summarizePrices([{ price: 22_900, compareAtPrice: null }])).toEqual({
      price: 22_900,
      compareAtPrice: null,
      discountPercent: null,
      hasPriceRange: false,
    });
  });

  it("shows the lowest price and flags a range when variants differ", () => {
    const summary = summarizePrices([
      { price: 89_900, compareAtPrice: null },
      { price: 69_900, compareAtPrice: null },
    ]);
    expect(summary).toEqual({ price: 69_900, compareAtPrice: null, discountPercent: null, hasPriceRange: true });
  });

  it("carries the discount of the cheapest variant", () => {
    const summary = summarizePrices([
      { price: 29_900, compareAtPrice: 34_900 },
      { price: 29_900, compareAtPrice: 34_900 },
    ]);
    expect(summary).toEqual({ price: 29_900, compareAtPrice: 34_900, discountPercent: 14, hasPriceRange: false });
  });

  it("keeps the first variant when several share the lowest price", () => {
    const summary = summarizePrices([
      { price: 5_900, compareAtPrice: null },
      { price: 5_900, compareAtPrice: 6_900 },
      { price: 6_900, compareAtPrice: null },
    ]);
    expect(summary?.compareAtPrice).toBeNull();
    expect(summary?.hasPriceRange).toBe(true);
  });
});
