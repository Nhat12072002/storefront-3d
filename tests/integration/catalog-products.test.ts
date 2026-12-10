import { describe, expect, it, vi } from "vitest";

import { getNewArrivalCutoff } from "@/domain/catalog/merchandising";
import { db } from "@/lib/db";
import {
  getAllProductSlugs,
  getBestSellers,
  getBrands,
  getCategories,
  getCategoryBySlug,
  getCollectionBySlug,
  getCollections,
  getComparisonProducts,
  getFeaturedCollections,
  getFeaturedProducts,
  getNewArrivals,
  getOnSaleProducts,
  getProductBySlug,
  getProductCardsBySlugs,
  getProductsByCollection,
  getRelatedProducts,
  searchSuggestions,
} from "@/server/catalog";

import { hasSeededDatabase } from "../setup/test-db";

/** Product pages, rails, search suggestions and the taxonomy, read from the seeded catalog. */
const isCatalogSeeded = hasSeededDatabase && (await db.product.count()) === 26;
const PLAN_BEST_SELLERS = ["sotto-one", "sotto-bud", "nordhavn-b2", "calder-can"];
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

describe.runIf(isCatalogSeeded)("product detail", () => {
  it("returns the Sotto One with its variants, images, specs and 3D model", async () => {
    const product = await getProductBySlug("sotto-one");
    expect(product).not.toBeNull();
    expect(product?.variants).toHaveLength(8);
    expect(product?.images).toHaveLength(10);
    expect(product?.images[0]?.url).toBe("/images/products/sotto-one/graphite-hero.webp");
    expect(product?.model3d).toMatchObject({ kind: "procedural" });
    expect(product?.specs.length).toBeGreaterThan(0);
    expect(product?.faqs.length).toBeGreaterThan(0);
    expect(product?.collections.map((collection) => collection.slug)).toContain("travel-light");
    expect(product?.isBestSeller).toBe(true);
    expect(product?.isNew).toBe(false);
  });

  it("answers null for an unknown slug and lists every product slug", async () => {
    expect(await getProductBySlug("no-such-product")).toBeNull();
    expect(await getAllProductSlugs()).toHaveLength(26);
  });

  it("shows the sold-out hook and the new earbuds on their cards", async () => {
    // "New" depends on the clock and the seed dates follow the day the database was seeded, so the
    // cards are read a week after the earbuds came out, however long ago the seed ran.
    const { publishedAt } = await db.product.findUniqueOrThrow({
      where: { slug: "sotto-bud" },
      select: { publishedAt: true },
    });
    if (!publishedAt) throw new Error("The seeded sotto-bud has no publication date.");
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(publishedAt.getTime() + WEEK_MS);
      const cards = await getProductCardsBySlugs(["halde-hook", "sotto-bud"]);
      const bySlug = new Map(cards.map((card) => [card.slug, card]));
      expect(bySlug.get("halde-hook")?.stockStatus).toBe("out_of_stock");
      expect(bySlug.get("sotto-bud")).toMatchObject({ isNew: true, isBestSeller: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it("compares products side by side", async () => {
    const compared = await getComparisonProducts(["sotto-one", "calder-drift"]);
    expect(compared.map((product) => product.slug).sort()).toEqual(["calder-drift", "sotto-one"]);
  });
});

describe.runIf(isCatalogSeeded)("merchandising rails", () => {
  it("features the products the plan marks as featured", async () => {
    const featured = await getFeaturedProducts(12);
    const expected = await db.product.findMany({ where: { isFeatured: true }, select: { slug: true } });
    expect(featured.map((card) => card.slug).sort()).toEqual(expected.map((row) => row.slug).sort());
  });

  it("ranks the plan's best sellers in the top six", async () => {
    const bestSellers = await getBestSellers(6);
    expect(bestSellers).toHaveLength(6);
    expect(bestSellers.map((card) => card.slug)).toEqual(expect.arrayContaining(PLAN_BEST_SELLERS));
    expect(bestSellers.every((card) => card.isBestSeller)).toBe(true);
  });

  it("lists new arrivals, sale items and a collection in its curated order", async () => {
    // Newest first and always full: the products inside the new-arrival window lead and say "New",
    // then the rail continues with the next newest (the plan has only four new arrivals).
    const now = new Date();
    const fresh = await getNewArrivals(12);
    const newest = await db.product.findMany({
      where: { publishedAt: { lte: now } },
      orderBy: [{ publishedAt: "desc" }, { name: "asc" }],
      take: 12,
      select: { slug: true },
    });
    expect(fresh.map((card) => card.slug)).toEqual(newest.map((row) => row.slug));
    expect(fresh.map((card) => card.slug)).toEqual(expect.arrayContaining(["sotto-bud", "calder-lantern"]));
    const inWindow = await db.product.count({ where: { publishedAt: { gte: getNewArrivalCutoff(now), lte: now } } });
    const newCount = Math.min(inWindow, fresh.length);
    expect(fresh.map((card) => card.isNew)).toEqual(fresh.map((_, index) => index < newCount));

    const onSale = await getOnSaleProducts(12);
    expect(onSale.map((card) => card.slug).sort()).toEqual(["calder-drift", "calder-pip", "sotto-radio"]);

    const evening = await getProductsByCollection("analog-evening");
    expect(evening.map((card) => card.slug)).toEqual([
      "okuri-tt1",
      "okuri-ttd",
      "okuri-hikari",
      "okuri-a1",
      "nordhavn-b2",
      "okuri-kumo",
    ]);
  });

  it("suggests related products without the product itself", async () => {
    const related = await getRelatedProducts("sotto-one", 4);
    expect(related.length).toBeGreaterThan(0);
    expect(related.length).toBeLessThanOrEqual(4);
    expect(related.map((card) => card.slug)).not.toContain("sotto-one");
  });
});

describe.runIf(isCatalogSeeded)("search suggestions and taxonomy", () => {
  it("suggests products and the brand for a brand name", async () => {
    const suggestions = await searchSuggestions("okuri");
    expect(suggestions.brands.map((brand) => brand.slug)).toContain("okuri");
    expect(suggestions.products.length).toBeGreaterThan(0);
    expect(suggestions.products.every((card) => card.brand.slug === "okuri")).toBe(true);
  });

  it("lists categories in menu order with product counts", async () => {
    const categories = await getCategories();
    expect(categories.map((category) => category.slug)).toEqual(["headphones", "earbuds", "speakers", "hi-fi", "accessories"]);
    expect(categories.reduce((sum, category) => sum + category.productCount, 0)).toBe(26);
    expect(await getCategoryBySlug("hi-fi")).toMatchObject({ name: expect.any(String), productCount: 5 });
    expect(await getCategoryBySlug("no-such-category")).toBeNull();
  });

  it("lists brands and collections", async () => {
    const brands = await getBrands();
    expect(brands).toHaveLength(5);
    expect(brands.reduce((sum, brand) => sum + brand.productCount, 0)).toBe(26);

    expect(await getCollections()).toHaveLength(4);
    const featured = await getFeaturedCollections();
    expect(featured.map((collection) => collection.slug).sort()).toEqual(["analog-evening", "studio-reference", "travel-light"]);
    expect(await getCollectionBySlug("small-rooms")).toMatchObject({ isFeatured: false });
  });
});
