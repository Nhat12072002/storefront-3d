import "server-only";

import { io } from "next/cache";

import { pageWindow, type AdminListResult, type SortDirection } from "@/components/admin/kit/list-query";
import { summarizeRatings } from "@/domain/catalog/rating";
import type { Prisma } from "@/generated/prisma/client";
import { ProductStatus, ReviewStatus } from "@/generated/prisma/enums";
import { authorize, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  firstIssueMessage,
  reviewStatusChangeSchema,
  type ReviewListQuery,
  type ReviewStatusChange,
} from "@/lib/validation/admin/engagement";
import { lockRowsForUpdate, textContains } from "@/server/db/dialect";
import { fail, ok, type ActionResult } from "@/types/action";

/** One review in the moderation list. */
export interface AdminReviewRow {
  id: string;
  rating: number;
  title: string;
  body: string;
  authorName: string;
  isVerifiedPurchase: boolean;
  status: ReviewStatus;
  /** ISO 8601. */
  createdAt: string;
  product: {
    id: string;
    slug: string;
    name: string;
    /** The store has a page for it: active, with a variant to sell (the store's own rule). */
    isInStore: boolean;
  };
}

const reviewRowSelect = {
  id: true,
  rating: true,
  title: true,
  body: true,
  authorName: true,
  isVerifiedPurchase: true,
  status: true,
  createdAt: true,
  product: { select: { id: true, slug: true, name: true, status: true, _count: { select: { variants: true } } } },
} satisfies Prisma.ReviewSelect;

/** The store's rule for a product page (VISIBLE_PRODUCT_WHERE): active, with at least one variant. */
function isProductInStore(product: { status: ProductStatus; _count: { variants: number } }): boolean {
  return product.status === ProductStatus.ACTIVE && product._count.variants > 0;
}

type ReviewRowRecord = Prisma.ReviewGetPayload<{ select: typeof reviewRowSelect }>;

function toAdminReviewRow(row: ReviewRowRecord): AdminReviewRow {
  return {
    id: row.id,
    rating: row.rating,
    title: row.title,
    body: row.body,
    authorName: row.authorName,
    isVerifiedPurchase: row.isVerifiedPurchase,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    product: {
      id: row.product.id,
      slug: row.product.slug,
      name: row.product.name,
      isInStore: isProductInStore(row.product),
    },
  };
}

/**
 * Every order ends with the id so pages never overlap when two reviews share a value. The status
 * sort keeps the newest first inside each status, so the default view is the queue, newest at the top.
 */
const REVIEW_ORDER: Record<ReviewListQuery["sort"], (dir: SortDirection) => Prisma.ReviewOrderByWithRelationInput[]> = {
  status: (dir) => [{ status: dir }, { createdAt: "desc" }, { id: "desc" }],
  date: (dir) => [{ createdAt: dir }, { id: dir }],
  rating: (dir) => [{ rating: dir }, { createdAt: "desc" }, { id: "desc" }],
};

/** The search ignores letter case on every database (textContains): "okuri" finds "Okuri A1". */
function reviewWhere({ q, filters }: ReviewListQuery): Prisma.ReviewWhereInput {
  return {
    status: filters.status,
    rating: filters.rating,
    ...(q
      ? {
          OR: [
            { product: { name: textContains(q) } },
            { authorName: textContains(q) },
            { title: textContains(q) },
            { body: textContains(q) },
          ],
        }
      : {}),
  };
}

/** One page of reviews for moderation: request-time data, render it under <Suspense>. */
export async function listAdminReviews(query: ReviewListQuery): Promise<AdminListResult<AdminReviewRow>> {
  await requirePermission("reviews.view");
  await io();
  const where = reviewWhere(query);
  const total = await db.review.count({ where });
  const window = pageWindow(total, query.page, query.perPage);
  const rows = await db.review.findMany({
    where,
    orderBy: REVIEW_ORDER[query.sort](query.dir),
    skip: window.skip,
    take: window.take,
    select: reviewRowSelect,
  });
  return {
    items: rows.map(toAdminReviewRow),
    total,
    page: window.page,
    pageCount: window.pageCount,
    perPage: query.perPage,
  };
}

/** Reviews nobody has published or rejected yet. */
export async function countPendingReviews(): Promise<number> {
  await requirePermission("reviews.view");
  await io();
  return db.review.count({ where: { status: ReviewStatus.PENDING } });
}

export interface ReviewStatusResult {
  status: ReviewStatus;
  /** The status the change replaced (what an undo goes back to); the same as `status` when unchanged. */
  previous: ReviewStatus;
  /** False when the review already had this status: nothing was written. */
  changed: boolean;
  /** What the caller expires: the product's reviews, its page and the listings that print its rating. */
  productId: string;
  productSlug: string;
}

const REVIEW_NOT_FOUND_MESSAGE = "This review no longer exists.";
const REVIEW_CONFLICT_MESSAGE = "This review changed meanwhile, so nothing was changed. The list is up to date again.";

/** What a change did, worded for where the review shows: a product out of the store has no page. */
function reviewStatusMessage(status: ReviewStatus, isInStore: boolean): string {
  switch (status) {
    case ReviewStatus.PUBLISHED:
      return isInStore
        ? "Review published. It shows on the product page."
        : "Review published. It shows once the product is in the store.";
    case ReviewStatus.REJECTED:
      return "Review rejected. It stays out of the store.";
    case ReviewStatus.PENDING:
      return "Review moved back to pending. It stays out of the store until it is published.";
  }
}

/**
 * Recompute the product's denormalised rating from its published reviews inside the transaction that
 * changed one of them, as submitReview does, so the cards, the rating filter and the product page
 * never disagree with the reviews they are computed from. The transaction locks the product row before
 * it changes a review (lockRowsForUpdate), so two changes to one product's reviews take turns and the
 * second recount sees the first.
 */
async function refreshProductRating(tx: Prisma.TransactionClient, productId: string): Promise<void> {
  const groups = await tx.review.groupBy({
    by: ["rating"],
    where: { productId, status: ReviewStatus.PUBLISHED },
    _count: { _all: true },
  });
  const summary = summarizeRatings(groups.map((group) => ({ rating: group.rating, count: group._count._all })));
  await tx.product.update({
    where: { id: productId },
    data: { ratingAverage: summary.average, ratingCount: summary.count },
  });
}

/**
 * Publish, reject or return a review to pending. Any status can follow any other: moderation is a
 * judgement that can be revisited. The input is validated here as well as in the action, because the
 * service is the authority on what it accepts.
 *
 * The write is a compare-and-set on the status it replaces: the one read just before, or `from` when
 * the caller names it (an undo). If the review no longer has that status the change is refused with
 * CONFLICT, so `previous` is always the status really replaced and an undo never overwrites a change
 * made meanwhile.
 */
export async function setReviewStatus(input: ReviewStatusChange): Promise<ActionResult<ReviewStatusResult>> {
  const auth = await authorize("reviews.moderate");
  if (!auth.ok) return auth;
  const parsed = reviewStatusChangeSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", firstIssueMessage(parsed.error));
  const { reviewId, status, from } = parsed.data;

  // A write path: keep it out of any prerender, like every uncached read (docs/CONVENTIONS.md section 4).
  await io();
  const review = await db.review.findUnique({
    where: { id: reviewId },
    select: {
      status: true,
      productId: true,
      product: { select: { slug: true, status: true, _count: { select: { variants: true } } } },
    },
  });
  if (!review) return fail("NOT_FOUND", REVIEW_NOT_FOUND_MESSAGE);

  const message = reviewStatusMessage(status, isProductInStore(review.product));
  const result = { status, productId: review.productId, productSlug: review.product.slug };
  if (review.status === status) return ok({ ...result, previous: status, changed: false }, message);

  const expected = from ?? review.status;
  const isWritten = await db.$transaction(async (tx) => {
    await lockRowsForUpdate(tx, "Product", [review.productId]);
    const { count } = await tx.review.updateMany({ where: { id: reviewId, status: expected }, data: { status } });
    if (count === 0) return false;
    await refreshProductRating(tx, review.productId);
    return true;
  });
  if (!isWritten) return fail("CONFLICT", REVIEW_CONFLICT_MESSAGE);
  return ok({ ...result, previous: expected, changed: true }, message);
}
