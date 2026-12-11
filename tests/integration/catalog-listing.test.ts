import { describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { listProducts, searchSuggestions } from "@/server/catalog";

import { hasSeededDatabase } from "../setup/test-db";

/**
 * The shop listing against the seeded catalog: filters, facets, sorting and pagination. Expected sets
 * are read from the database where the seed decides them, so the suite does not repeat seed data.
 */
const isCatalogSeeded = hasSeededDatabase && (await db.product.count()) === 26;
const ALL = { pageSize: 48 } as const;

async function slugsWithVariant(where: { colorKey?: string; size?: string }): Promise<string[]> {
  const rows = await db.product.findMany({ where: { variants: { some: where } }, select: { slug: true } });
  return rows.map((row) => row.slug).sort();
}

function slugsOf(result: { items: Array<{ slug: string }> }): string[] {
  return result.items.map((item) => item.slug).sort();
}

describe.runIf(isCatalogSeeded)("listProducts with the seeded catalog", () => {
  it("pages through all 26 products, twelve at a time, and clamps a page past the end", async () => {
    const first = await listProducts({});
    expect(first).toMatchObject({ total: 26, page: 1, pageSize: 12, pageCount: 3 });
    expect(first.items).toHaveLength(12);
    const beyond = await listProducts({ page: 99 });
    expect(beyond).toMatchObject({ page: 3, pageCount: 3 });
    expect(beyond.items).toHaveLength(2);
  });

  it("filters by category and keeps the other categories in the facet counts", async () => {
    const result = await listProducts({ ...ALL, category: "headphones" });
    expect(slugsOf(result)).toEqual(
      ["calder-drift", "halde-atelier", "okuri-kumo", "sotto-one", "sotto-one-open", "sotto-studio"].sort(),
    );
    const counts = Object.fromEntries(result.facets.categories.map((option) => [option.value, option.count]));
    expect(counts).toMatchObject({ headphones: 6, earbuds: 4, speakers: 7, "hi-fi": 5, accessories: 4 });
  });

  it("filters by brand, colour and size", async () => {
    const okuri = await listProducts({ ...ALL, brands: ["okuri"] });
    expect(okuri.items.every((item) => item.brand.slug === "okuri")).toBe(true);
    expect(okuri.total).toBe(6);

    const walnut = await listProducts({ ...ALL, colors: ["walnut"] });
    expect(slugsOf(walnut)).toEqual(await slugsWithVariant({ colorKey: "walnut" }));
    const walnutOption = walnut.facets.colors.find((option) => option.value === "walnut");
    expect(walnutOption).toMatchObject({ count: walnut.total });
    expect(walnutOption?.hex).toMatch(/^#[0-9a-f]{6}$/i);

    const large = await listProducts({ ...ALL, sizes: ["6.5 in"] });
    expect(slugsOf(large)).toEqual(["nordhavn-b2"]);
  });

  it("filters by price, sale, stock and rating", async () => {
    const premium = await listProducts({ ...ALL, minPrice: 100_000 });
    expect(slugsOf(premium)).toEqual(["nordhavn-t5", "okuri-a1", "okuri-hikari", "okuri-ttd"]);

    const onSale = await listProducts({ ...ALL, onSale: true });
    expect(slugsOf(onSale)).toEqual(["calder-drift", "calder-pip", "sotto-radio"]);
    expect(onSale.items.every((item) => item.compareAtPrice !== null && item.compareAtPrice > item.price)).toBe(true);

    const inStock = await listProducts({ ...ALL, inStock: true });
    expect(slugsOf(inStock)).not.toContain("halde-hook");
    expect(slugsOf(inStock)).toContain("calder-drift");

    // Ratings filter in whole stars, as the shop offers them (4, 3 and 2 and up). The query normaliser
    // drops any other value as malformed, like a hand-edited URL, so a fractional minimum filters nothing.
    const wellRated = await listProducts({ ...ALL, minRating: 4 });
    const rated = await db.product.findMany({ where: { ratingAverage: { gte: 4 } }, select: { slug: true } });
    expect(wellRated.total).toBeGreaterThan(0);
    expect(slugsOf(wellRated)).toEqual(rated.map((row) => row.slug).sort());
    expect((await listProducts({ ...ALL, minRating: 4.5 })).total).toBe((await listProducts(ALL)).total);
  });

  it("sorts by price, novelty and sales", async () => {
    const ascending = await listProducts({ ...ALL, sort: "price-asc" });
    const prices = ascending.items.map((item) => item.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));

    const descending = await listProducts({ ...ALL, sort: "price-desc" });
    expect(descending.items[0]?.slug).toBe("nordhavn-t5");

    const newest = await listProducts({ ...ALL, sort: "newest" });
    const latest = await db.product.findFirstOrThrow({ orderBy: { publishedAt: "desc" }, select: { slug: true } });
    expect(newest.items[0]?.slug).toBe(latest.slug);

    const bestSelling = await listProducts({ ...ALL, sort: "best-selling" });
    const top = await db.product.findFirstOrThrow({ orderBy: { salesCount: "desc" }, select: { slug: true } });
    expect(bestSelling.items[0]?.slug).toBe(top.slug);
  });

  it("searches names, brands, tags and colours, ignoring case", async () => {
    const byBrand = await listProducts({ ...ALL, q: "Nordhavn" });
    expect(byBrand.items.length).toBeGreaterThan(0);
    expect(byBrand.items.every((item) => item.brand.slug === "nordhavn")).toBe(true);

    const byColour = await listProducts({ ...ALL, q: "walnut" });
    expect(slugsOf(byColour)).toEqual(expect.arrayContaining(["okuri-tt1", "halde-arc"]));

    const nothing = await listProducts({ ...ALL, q: "zzzz-no-such-thing" });
    expect(nothing.total).toBe(0);
  });

  // PostgreSQL refuses U+0000 in a text value: "?q=%00" used to fail the query on every page that
  // searches, and the suggestions API answered 500. Control characters now separate words.
  it("treats control characters in the search text as spaces", async () => {
    // Like a search made only of punctuation: nothing to match, and no error.
    expect((await listProducts({ ...ALL, q: "\u0000" })).total).toBe(0);

    const byBrand = await listProducts({ ...ALL, q: "Nordhavn" });
    expect(slugsOf(await listProducts({ ...ALL, q: "\u0000Nordhavn\u0000" }))).toEqual(slugsOf(byBrand));

    const suggestions = await searchSuggestions("nord\u0000");
    expect(suggestions.brands.map((brand) => brand.slug)).toContain("nordhavn");
    expect(await searchSuggestions("\u0000")).toEqual({ products: [], categories: [], brands: [], terms: [] });
  });
});
