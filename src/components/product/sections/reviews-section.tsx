import { RatingStars } from "@/components/commerce";
import { Container, Grid, Section } from "@/components/ui/layout";
import { getProductReviews, getReviewSummary } from "@/server/reviews";
import type { ProductDetailDTO, ReviewDTO } from "@/types/catalog";

import { SectionHeading } from "./section-heading";

const REVIEW_PAGE_SIZE = 6;
const STARS_HIGH_TO_LOW = [5, 4, 3, 2, 1] as const;
const REVIEW_DATE = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export interface ReviewsSectionProps {
  product: ProductDetailDTO;
  /** Section number on the page. */
  index: number;
}

function ReviewItem({ review }: { review: ReviewDTO }) {
  return (
    <li className="grid gap-4 border-b border-line py-8 md:grid-cols-[11rem_1fr] md:gap-gutter">
      <div className="flex flex-col gap-2">
        <RatingStars value={review.rating} size="sm" />
        <p className="type-label text-fg">{review.authorName}</p>
        <p className="type-label text-fg-muted">
          <time dateTime={review.createdAt}>{REVIEW_DATE.format(new Date(review.createdAt))}</time>
        </p>
        {review.isVerifiedPurchase ? <p className="type-label text-accent">Verified purchase</p> : null}
      </div>
      <div>
        <h3 className="text-title-sm">{review.title}</h3>
        <p className="mt-3 max-w-[62ch] text-body text-fg-muted">{review.body}</p>
      </div>
    </li>
  );
}

/**
 * Reviews: the average large with its spread drawn as blueprint bars, beside the latest reviews.
 * Only published reviews are shown, newest first.
 */
export async function ReviewsSection({ product, index }: ReviewsSectionProps) {
  const [summary, page] = await Promise.all([
    getReviewSummary(product.id),
    getProductReviews(product.id, { pageSize: REVIEW_PAGE_SIZE }),
  ]);
  const largest = Math.max(1, ...summary.distribution);

  return (
    <Section id="reviews" aria-labelledby="reviews-title">
      <Container>
        <Grid className="gap-y-14">
          <div className="col-span-4 md:col-span-8 lg:col-span-4">
            <SectionHeading
              index={index}
              label="Reviews"
              headingId="reviews-title"
              title={summary.count > 0 ? "What owners say." : "No reviews yet."}
            />
            {summary.count > 0 ? (
              <div className="mt-10 md:mt-12">
                <p className="text-display leading-none">{summary.average.toFixed(1)}</p>
                <RatingStars value={summary.average} count={summary.count} className="mt-4" />
                <ul className="mt-10 flex flex-col gap-3" aria-label="Ratings by stars">
                  {STARS_HIGH_TO_LOW.map((stars) => {
                    const count = summary.distribution[stars - 1] ?? 0;
                    return (
                      <li key={stars} className="grid grid-cols-[4ch_1fr_3ch] items-center gap-4 type-label">
                        <span className="type-figure">{stars} ★</span>
                        <span aria-hidden="true" className="relative h-px bg-line">
                          <span
                            className="absolute -top-px left-0 h-[3px] bg-accent-line"
                            style={{ width: `${(count / largest) * 100}%` }}
                          />
                        </span>
                        <span className="text-right type-figure text-fg-muted">
                          {count}
                          <span className="sr-only"> {count === 1 ? "review" : "reviews"}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="mt-8 max-w-[36ch] text-body text-fg-muted">
                Owners can review the {product.name} once theirs has arrived.
              </p>
            )}
          </div>
          {page.items.length > 0 ? (
            <ol className="col-span-4 border-t border-line md:col-span-8 lg:col-span-7 lg:col-start-6">
              {page.items.map((review) => (
                <ReviewItem key={review.id} review={review} />
              ))}
            </ol>
          ) : null}
        </Grid>
      </Container>
    </Section>
  );
}
