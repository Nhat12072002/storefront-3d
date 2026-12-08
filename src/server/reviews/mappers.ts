import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ReviewDTO } from "@/types/catalog";

/** Columns a public review shows. The author's user id never leaves the server. */
export const reviewSelect = {
  id: true,
  authorName: true,
  rating: true,
  title: true,
  body: true,
  isVerifiedPurchase: true,
  createdAt: true,
} satisfies Prisma.ReviewSelect;

type ReviewRow = Prisma.ReviewGetPayload<{ select: typeof reviewSelect }>;

export function toReviewDTO(row: ReviewRow): ReviewDTO {
  return {
    id: row.id,
    authorName: row.authorName,
    rating: row.rating,
    title: row.title,
    body: row.body,
    isVerifiedPurchase: row.isVerifiedPurchase,
    createdAt: row.createdAt.toISOString(),
  };
}
