import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { BEST_SELLER_RANK_LIMIT } from "@/domain/catalog/merchandising";
import { db } from "@/lib/db";
import { CacheTags } from "@/server/cache-tags";

import type { CardContext } from "./mappers";
import { VISIBLE_PRODUCT_WHERE } from "./selects";

/**
 * Cache lifetime of every catalog read: `cacheLife("hours")`, restated in each cached function
 * because Next.js wants the call next to its `"use cache"` directive.
 *
 * Why "hours": product DTOs carry `isNew`, which comes from the clock (publishedAt + the new-arrival
 * window). Reading the clock inside a cached function freezes it into the entry, so the lifetime is
 * how stale the flag can get. "hours" revalidates after one hour and expires after one day, which is
 * harmless for a flag with a 60-day window; "days" or "max" would keep a "New" badge for up to a week
 * or a year too long. Everything else in the entry (price, stock, reviews) is expired by tag as soon
 * as it changes, so the lifetime is only the safety net for a missed invalidation.
 */

/** Ids of the products that currently wear the "Best seller" flag. Products that never sold do not qualify. */
async function getBestSellerIds(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products);

  const rows = await db.product.findMany({
    where: { ...VISIBLE_PRODUCT_WHERE, salesCount: { gt: 0 } },
    orderBy: [{ salesCount: "desc" }, { id: "asc" }],
    take: BEST_SELLER_RANK_LIMIT,
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

/**
 * Context for the card mappers. Call it only from inside a `"use cache"` function: it reads the
 * clock, which Next.js rejects during a prerender outside a cache scope.
 */
export async function loadCardContext(): Promise<CardContext> {
  const bestSellerIds = await getBestSellerIds();
  return { now: new Date(), bestSellerIds: new Set(bestSellerIds) };
}
