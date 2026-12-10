import "server-only";

import { io } from "next/cache";

import { summarizeRatings } from "@/domain/catalog/rating";
import { Prisma } from "@/generated/prisma/client";
import { OrderStatus, ProductStatus, ReviewStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { toFieldErrors } from "@/lib/validation/address";
import { reviewInputSchema, type ReviewInput } from "@/lib/validation/review";
import { lockRowsForUpdate } from "@/server/db/dialect";
import type { SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";
import type { ReviewDTO } from "@/types/catalog";

import { reviewSelect, toReviewDTO } from "./mappers";

/** The stored review plus the slug of its product, which the caller needs to expire `productTags(slug)`. */
export interface SubmittedReview extends ReviewDTO {
  productSlug: string;
}

const UNIQUE_CONSTRAINT_VIOLATION = "P2002";
const ALREADY_REVIEWED_MESSAGE = "You have already reviewed this product.";

/** Public reviews show the first name and the initial of the last name ("Mira K."). */
function formatAuthorName(user: SessionUser): string {
  const firstName = user.firstName.trim();
  const initial = user.lastName.trim().charAt(0).toUpperCase();
  return initial ? `${firstName} ${initial}.` : firstName;
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_CONSTRAINT_VIOLATION;
}

/**
 * A purchase counts once an order containing the product exists and was not cancelled. Order lines
 * keep a productId snapshot; the variant link covers a line that was written without one.
 */
async function hasPurchased(userId: string, productId: string): Promise<boolean> {
  const item = await db.orderItem.findFirst({
    where: {
      order: { userId, status: { not: OrderStatus.CANCELLED } },
      OR: [{ productId }, { variant: { productId } }],
    },
    select: { id: true },
  });
  return item !== null;
}

/**
 * Store a review and refresh the product's denormalised rating in one transaction, so the average
 * shown on cards can never disagree with the reviews it was computed from. The product row is locked
 * first: a review of the same product written at the same moment waits, then counts this one too, so
 * neither rating overwrites the other with a count that misses a review (PostgreSQL; see
 * lockRowsForUpdate).
 */
async function createReview(
  user: SessionUser,
  input: ReviewInput,
  isVerifiedPurchase: boolean,
): Promise<SubmittedReview> {
  return db.$transaction(async (tx) => {
    await lockRowsForUpdate(tx, "Product", [input.productId]);
    const review = await tx.review.create({
      data: {
        productId: input.productId,
        userId: user.id,
        authorName: formatAuthorName(user),
        rating: input.rating,
        title: input.title,
        body: input.body,
        isVerifiedPurchase,
        // The demo has no moderation queue: reviews go live at once.
        status: ReviewStatus.PUBLISHED,
      },
      select: reviewSelect,
    });
    const groups = await tx.review.groupBy({
      by: ["rating"],
      where: { productId: input.productId, status: ReviewStatus.PUBLISHED },
      _count: { _all: true },
    });
    const summary = summarizeRatings(groups.map((group) => ({ rating: group.rating, count: group._count._all })));
    const product = await tx.product.update({
      where: { id: input.productId },
      data: { ratingAverage: summary.average, ratingCount: summary.count },
      select: { slug: true },
    });
    return { ...toReviewDTO(review), productSlug: product.slug };
  });
}

/**
 * Publish a review. One review per customer per product: a second attempt is a CONFLICT.
 * The input is validated here as well as in the action, because the service is the authority on
 * what a review may contain and can be called from other code.
 */
export async function submitReview(user: SessionUser, input: ReviewInput): Promise<ActionResult<SubmittedReview>> {
  const parsed = reviewInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION", "Check the highlighted fields and try again.", toFieldErrors(parsed.error));
  }
  const review = parsed.data;

  // A write path: keep it out of any prerender, like every uncached read (docs/CONVENTIONS.md section 4).
  await io();
  const [product, existing] = await Promise.all([
    db.product.findFirst({ where: { id: review.productId, status: ProductStatus.ACTIVE }, select: { id: true } }),
    db.review.findUnique({
      where: { productId_userId: { productId: review.productId, userId: user.id } },
      select: { id: true },
    }),
  ]);
  if (!product) return fail("NOT_FOUND", "This product is no longer available for review.");
  if (existing) return fail("CONFLICT", ALREADY_REVIEWED_MESSAGE);

  try {
    const isVerifiedPurchase = await hasPurchased(user.id, review.productId);
    return ok(await createReview(user, review, isVerifiedPurchase), "Your review is published.");
  } catch (error) {
    // Two submissions racing past the check above: the unique index decides, and the loser is a conflict.
    if (isUniqueConstraintViolation(error)) return fail("CONFLICT", ALREADY_REVIEWED_MESSAGE);
    throw error;
  }
}
