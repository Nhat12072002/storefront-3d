/**
 * Rating rules shared by the review summary and the denormalised Product.ratingAverage / ratingCount.
 */
import type { ReviewSummaryDTO } from "@/types/catalog";

export const MIN_RATING = 1;
export const MAX_RATING = 5;

/** Averages are stored with two decimals so equal ratings compare equal when sorting. */
const AVERAGE_PRECISION = 100;

export interface RatingCount {
  /** Star value, MIN_RATING to MAX_RATING. */
  rating: number;
  /** Number of published reviews with that value. */
  count: number;
}

export function roundRatingAverage(average: number): number {
  return Math.round(average * AVERAGE_PRECISION) / AVERAGE_PRECISION;
}

/** Summary of a product's published reviews. Star values outside the valid range are ignored. */
export function summarizeRatings(counts: readonly RatingCount[]): ReviewSummaryDTO {
  const distribution: ReviewSummaryDTO["distribution"] = [0, 0, 0, 0, 0];
  let total = 0;
  let weightedSum = 0;
  for (const { rating, count } of counts) {
    if (!Number.isInteger(rating) || rating < MIN_RATING || rating > MAX_RATING) continue;
    distribution[rating - MIN_RATING] += count;
    total += count;
    weightedSum += rating * count;
  }
  return { average: total === 0 ? 0 : roundRatingAverage(weightedSum / total), count: total, distribution };
}
