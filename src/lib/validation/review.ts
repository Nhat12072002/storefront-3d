/**
 * Product review validation, shared by the review form (native constraints), the Server Action and
 * the review service.
 */
import { z } from "zod";

import { MAX_RATING, MIN_RATING } from "@/domain/catalog/rating";
import type { ActionErrorCode, FormState } from "@/types/action";
import type { ReviewDTO } from "@/types/catalog";

export const REVIEW_TITLE_MIN_LENGTH = 3;
export const REVIEW_TITLE_MAX_LENGTH = 80;
export const REVIEW_BODY_MIN_LENGTH = 10;
export const REVIEW_BODY_MAX_LENGTH = 2000;

export const REVIEW_SORTS = ["newest", "highest", "lowest"] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];

export const REVIEW_SORT_LABELS: Record<ReviewSort, string> = {
  newest: "Newest",
  highest: "Highest rated",
  lowest: "Lowest rated",
};

export const DEFAULT_REVIEW_SORT: ReviewSort = "newest";
export const DEFAULT_REVIEW_PAGE_SIZE = 6;
export const MAX_REVIEW_PAGE_SIZE = 24;

/** Database ids are cuids; the bound keeps junk out of queries and cache tags. */
const MAX_ID_LENGTH = 40;
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const RATING_MESSAGE = `Choose a rating from ${MIN_RATING} to ${MAX_RATING}`;

export function isValidEntityId(value: string): boolean {
  return value.length > 0 && value.length <= MAX_ID_LENGTH && ID_PATTERN.test(value);
}

export const reviewInputSchema = z.object({
  productId: z.string().trim().refine(isValidEntityId, "Choose a product to review"),
  // Forms send the rating as text; a missing or non-numeric value fails the range check below.
  rating: z.coerce
    .number(RATING_MESSAGE)
    .int(RATING_MESSAGE)
    .min(MIN_RATING, RATING_MESSAGE)
    .max(MAX_RATING, RATING_MESSAGE),
  title: z
    .string()
    .trim()
    .min(REVIEW_TITLE_MIN_LENGTH, `Give your review a title of at least ${REVIEW_TITLE_MIN_LENGTH} characters`)
    .max(REVIEW_TITLE_MAX_LENGTH, `Keep the title to ${REVIEW_TITLE_MAX_LENGTH} characters or fewer`),
  body: z
    .string()
    .trim()
    .min(REVIEW_BODY_MIN_LENGTH, `Write at least ${REVIEW_BODY_MIN_LENGTH} characters`)
    .max(REVIEW_BODY_MAX_LENGTH, `Keep your review to ${REVIEW_BODY_MAX_LENGTH} characters or fewer`),
});

/** A validated review, ready for the service. */
export type ReviewInput = z.infer<typeof reviewInputSchema>;

/**
 * State of the review form (`useActionState`). `code` tells the form why a submit failed, so it
 * can offer a sign-in link for UNAUTHENTICATED instead of a bare message.
 */
export interface ReviewFormState extends FormState<ReviewDTO> {
  code?: ActionErrorCode;
}
