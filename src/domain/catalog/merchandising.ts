/**
 * Merchandising flags shown on product cards ("New", "Best seller").
 */
import { POLICIES } from "@/config/store";

/** A product is a best seller while it ranks within this many places by units sold. */
export const BEST_SELLER_RANK_LIMIT = 6;

/** Most products the comparison view puts side by side. */
export const MAX_COMPARISON_PRODUCTS = 4;

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const SORT_LOCALE = "en";

export interface RelatedCandidate {
  name: string;
  salesCount: number;
  /** Shares the category of the product being viewed (otherwise it shares a collection or the brand). */
  isSameCategory: boolean;
}

/** "You may also like" order: same category first, then what sells most. */
export function rankRelatedProducts<TCandidate extends RelatedCandidate>(
  candidates: readonly TCandidate[],
): TCandidate[] {
  return [...candidates].sort(
    (a, b) =>
      Number(b.isSameCategory) - Number(a.isSameCategory) ||
      b.salesCount - a.salesCount ||
      a.name.localeCompare(b.name, SORT_LOCALE),
  );
}

/** Earliest publication date that still counts as a new arrival at `now`. */
export function getNewArrivalCutoff(now: Date, windowDays: number = POLICIES.newArrivalDays): Date {
  return new Date(now.getTime() - windowDays * MILLISECONDS_PER_DAY);
}

/** Unpublished products and products dated in the future are never "new". */
export function isNewArrival(
  publishedAt: Date | null,
  now: Date,
  windowDays: number = POLICIES.newArrivalDays,
): boolean {
  if (!publishedAt) return false;
  const publishedTime = publishedAt.getTime();
  return publishedTime <= now.getTime() && publishedTime >= getNewArrivalCutoff(now, windowDays).getTime();
}
