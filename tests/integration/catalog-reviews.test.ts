import { describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { getProductReviews, getReviewSummary } from "@/server/reviews/queries";

import { hasSeededDatabase } from "../setup/test-db";

/**
 * Review summaries and pages for the seeded reviews. Only published reviews are shown; the summary
 * agrees with the rating stored on the product. (The queries are imported directly: the review
 * index also exports the write path, which needs a part of next/cache the test stub leaves out.)
 */
const isCatalogSeeded = hasSeededDatabase && (await db.review.count({ where: { status: "PUBLISHED" } })) > 0;

async function mostReviewed() {
  return db.product.findFirstOrThrow({
    orderBy: [{ ratingCount: "desc" }, { id: "asc" }],
    select: { id: true, ratingAverage: true, ratingCount: true },
  });
}

describe.runIf(isCatalogSeeded)("product reviews", () => {
  it("summarises the published reviews as the product card does", async () => {
    const product = await mostReviewed();
    const summary = await getReviewSummary(product.id);
    expect(summary.count).toBe(product.ratingCount);
    expect(summary.average).toBeCloseTo(product.ratingAverage, 2);
    expect(summary.distribution.reduce((sum, count) => sum + count, 0)).toBe(product.ratingCount);
  });

  it("pages through published reviews, newest first, and never shows held or rejected ones", async () => {
    const product = await mostReviewed();
    const page = await getProductReviews(product.id, { pageSize: 6 });
    expect(page.total).toBe(product.ratingCount);
    expect(page.items.length).toBeLessThanOrEqual(6);
    const dates = page.items.map((review) => review.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());

    const hidden = await db.review.findMany({ where: { status: { not: "PUBLISHED" } }, select: { id: true } });
    const all = await getProductReviews(product.id, { pageSize: 24 });
    expect(all.items.some((review) => hidden.some((row) => row.id === review.id))).toBe(false);
  });

  it("sorts by rating in both directions", async () => {
    const product = await mostReviewed();
    const lowest = await getProductReviews(product.id, { pageSize: 24, sort: "lowest" });
    const ratings = lowest.items.map((review) => review.rating);
    expect(ratings).toEqual([...ratings].sort((a, b) => a - b));
    const highest = await getProductReviews(product.id, { pageSize: 24, sort: "highest" });
    expect(highest.items[0]?.rating).toBe(Math.max(...ratings));
  });

  it("marks seeded reviews as verified purchases with a short author name", async () => {
    const product = await mostReviewed();
    const page = await getProductReviews(product.id, { pageSize: 24 });
    for (const review of page.items) {
      expect(review.isVerifiedPurchase).toBe(true);
      expect(review.authorName).toMatch(/^\S.* \p{Lu}\.$/u);
    }
  });
});
