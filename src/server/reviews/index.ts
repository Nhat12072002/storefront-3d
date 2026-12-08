import "server-only";

/**
 * Review service: published reviews and rating summaries (cached per product under
 * `CacheTags.reviews(productId)`) and review submission.
 */
export { getProductReviews, getReviewSummary } from "./queries";
export type { ReviewListOptions, ReviewPage } from "./queries";
export { submitReview } from "./submit-review";
export type { SubmittedReview } from "./submit-review";
