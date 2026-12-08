import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { summarizeRatings } from "@/domain/catalog/rating";
import type { Prisma } from "@/generated/prisma/client";
import { ReviewStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { clamp } from "@/lib/utils";
import {
  DEFAULT_REVIEW_PAGE_SIZE,
  DEFAULT_REVIEW_SORT,
  MAX_REVIEW_PAGE_SIZE,
  REVIEW_SORTS,
  isValidEntityId,
  type ReviewSort,
} from "@/lib/validation/review";
import { CacheTags } from "@/server/cache-tags";
import type { ReviewDTO, ReviewSummaryDTO } from "@/types/catalog";

import { reviewSelect, toReviewDTO } from "./mappers";

export interface ReviewListOptions {
  page?: number;
  pageSize?: number;
  sort?: ReviewSort;
}

export interface ReviewPage {
  items: ReviewDTO[];
  total: number;
  page: number;
  pageCount: number;
}

type NormalizedReviewListOptions = Required<ReviewListOptions>;

/** Bounds the page number so junk values cannot mint unlimited cache entries. */
const MAX_REVIEW_PAGE = 1000;

/** Every order ends with the id so pages never overlap when two reviews share a timestamp. */
const REVIEW_ORDER: Record<ReviewSort, Prisma.ReviewOrderByWithRelationInput[]> = {
  newest: [{ createdAt: "desc" }, { id: "desc" }],
  highest: [{ rating: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  lowest: [{ rating: "asc" }, { createdAt: "desc" }, { id: "desc" }],
};

function toCount(value: number | undefined, fallback: number, max: number): number {
  return value !== undefined && Number.isInteger(value) ? clamp(value, 1, max) : fallback;
}

/**
 * Review text only changes through submitReview and moderation, and both expire the product's
 * review tag. The one-hour lifetime is the safety net for a mutation that forgets to.
 */
async function loadReviewPage(productId: string, options: NormalizedReviewListOptions): Promise<ReviewPage> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.reviews(productId));

  const where = { productId, status: ReviewStatus.PUBLISHED } satisfies Prisma.ReviewWhereInput;
  const total = await db.review.count({ where });
  const pageCount = Math.ceil(total / options.pageSize);
  const page = Math.min(options.page, Math.max(1, pageCount));
  const rows = await db.review.findMany({
    where,
    orderBy: REVIEW_ORDER[options.sort],
    skip: (page - 1) * options.pageSize,
    take: options.pageSize,
    select: reviewSelect,
  });
  return { items: rows.map(toReviewDTO), total, page, pageCount };
}

/**
 * Published reviews of a product, one page at a time. A page past the end returns the last page.
 * The options are normalised before the cached read because they are part of its cache key.
 */
export async function getProductReviews(productId: string, options: ReviewListOptions = {}): Promise<ReviewPage> {
  if (!isValidEntityId(productId)) return { items: [], total: 0, page: 1, pageCount: 0 };
  return loadReviewPage(productId, {
    page: toCount(options.page, 1, MAX_REVIEW_PAGE),
    pageSize: toCount(options.pageSize, DEFAULT_REVIEW_PAGE_SIZE, MAX_REVIEW_PAGE_SIZE),
    sort: REVIEW_SORTS.find((sort) => sort === options.sort) ?? DEFAULT_REVIEW_SORT,
  });
}

async function loadReviewSummary(productId: string): Promise<ReviewSummaryDTO> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.reviews(productId));

  const groups = await db.review.groupBy({
    by: ["rating"],
    where: { productId, status: ReviewStatus.PUBLISHED },
    _count: { _all: true },
  });
  return summarizeRatings(groups.map((group) => ({ rating: group.rating, count: group._count._all })));
}

/** Average, count and star distribution of a product's published reviews. */
export async function getReviewSummary(productId: string): Promise<ReviewSummaryDTO> {
  if (!isValidEntityId(productId)) return summarizeRatings([]);
  return loadReviewSummary(productId);
}
