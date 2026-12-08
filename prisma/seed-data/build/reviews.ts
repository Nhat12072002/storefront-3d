/**
 * Reviews from customers who bought the product and had it delivered: every seeded review is a verified
 * purchase, written days or weeks after the parcel arrived. The newest few still wait for moderation,
 * and the product's rating counts published reviews only, as the review service computes it.
 */
import { summarizeRatings } from "@/domain/catalog/rating";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, ReviewStatus } from "@/generated/prisma/enums";
import { reviewInputSchema } from "@/lib/validation/review";

import { DEMO_CUSTOMER_REVIEW, REJECTED_REVIEW, REVIEW_TEXTS, type SeedReviewText } from "../reviews";
import { MINUTES_PER_DAY, daysAfter, minutesAfter } from "../support/clock";
import { seedId } from "../support/ids";
import type { Rng } from "../support/random";

import type { CatalogProduct } from "./catalog";
import type { GeneratedOrder } from "./orders/history";
import type { Person } from "./people";

/** Share of delivered purchases that get a review, before the authored texts run out. */
const REVIEW_CHANCE = 0.6;
const REVIEW_DELAY_MINUTES = { min: 3 * MINUTES_PER_DAY, max: 40 * MINUTES_PER_DAY } as const;
/** The newest reviews are still in the moderation queue on the day of seeding. */
const PENDING_REVIEW_COUNT = 3;
/** The off-topic review was written the day after the parcel arrived. */
const REJECTED_REVIEW_DELAY_DAYS = 1;
/**
 * The first reviews of a product come mostly from its keenest buyers. Texts are ordered by rating plus a
 * random amount up to this many stars, so early reviews lean positive without always being the best ones.
 */
const EARLY_ENTHUSIASM_STARS = 2.5;

export interface SeedReview {
  product: CatalogProduct;
  customer: Person;
  text: SeedReviewText;
  status: ReviewStatus;
  createdAt: Date;
}

export interface ReviewPlanInput {
  orders: readonly GeneratedOrder[];
  catalog: readonly CatalogProduct[];
  demoCustomer: Person;
  now: Date;
}

interface Purchase {
  product: CatalogProduct;
  customer: Person;
  deliveredAt: Date;
}

/** Public reviews show the first name and the initial of the last name, as the review service writes them. */
export function authorName(person: Pick<Person, "firstName" | "lastName">): string {
  const initial = person.lastName.trim().charAt(0).toUpperCase();
  return initial ? `${person.firstName.trim()} ${initial}.` : person.firstName.trim();
}

/** Each account holder once per product: the first delivered order that contained it. */
function deliveredPurchases(orders: readonly GeneratedOrder[], excludedEmail: string): Purchase[] {
  const seen = new Set<string>();
  const purchases: Purchase[] = [];
  for (const order of orders) {
    const { status, deliveredAt } = order.lifecycle.state;
    if (!order.customer.userId || order.customer.email === excludedEmail) continue;
    if (status !== OrderStatus.DELIVERED || !deliveredAt) continue;
    for (const { product } of order.lines) {
      const key = `${product.id}:${order.customer.userId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      purchases.push({ product, customer: order.customer, deliveredAt });
    }
  }
  return purchases;
}

function assertKnownSlugs(catalog: readonly CatalogProduct[]): void {
  const slugs = new Set(catalog.map((product) => product.seed.slug));
  for (const slug of [...Object.keys(REVIEW_TEXTS), DEMO_CUSTOMER_REVIEW.productSlug, REJECTED_REVIEW.productSlug]) {
    if (!slugs.has(slug)) throw new Error(`Review copy is written for "${slug}", which is not an authored product.`);
  }
}

/** Purchases whose buyer wrote a review by `now`, with its date; the rest are returned as `silent`. */
function splitByWriters(purchases: readonly Purchase[], now: Date, rng: Rng) {
  const writers: Array<Purchase & { createdAt: Date }> = [];
  const silent: Purchase[] = [];
  for (const purchase of purchases) {
    const stream = rng.fork(`${purchase.product.seed.slug}:${purchase.customer.email}`);
    const createdAt = minutesAfter(purchase.deliveredAt, stream.int(REVIEW_DELAY_MINUTES.min, REVIEW_DELAY_MINUTES.max));
    if (stream.chance(REVIEW_CHANCE) && createdAt <= now) writers.push({ ...purchase, createdAt });
    else silent.push(purchase);
  }
  return { writers, silent };
}

function orderTexts(texts: readonly SeedReviewText[], rng: Rng): SeedReviewText[] {
  return texts
    .map((text) => ({ text, weight: text.rating + rng.float(0, EARLY_ENTHUSIASM_STARS) }))
    .sort((a, b) => b.weight - a.weight)
    .map(({ text }) => text);
}

/** Hand out each product's texts to its writers, oldest first; buyers beyond the last text stay silent. */
function assignTexts(writers: ReadonlyArray<Purchase & { createdAt: Date }>, rng: Rng): SeedReview[] {
  const bySlug = new Map<string, Array<Purchase & { createdAt: Date }>>();
  for (const writer of writers) bySlug.set(writer.product.seed.slug, [...(bySlug.get(writer.product.seed.slug) ?? []), writer]);
  return [...bySlug].flatMap(([slug, productWriters]) => {
    const texts = orderTexts(REVIEW_TEXTS[slug] ?? [], rng.fork(`texts:${slug}`));
    const ordered = [...productWriters].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const reviews: SeedReview[] = [];
    for (const [index, text] of texts.entries()) {
      const writer = ordered[index];
      if (!writer) break;
      reviews.push({ product: writer.product, customer: writer.customer, text, status: ReviewStatus.PUBLISHED, createdAt: writer.createdAt });
    }
    return reviews;
  });
}

function demoCustomerReview(input: ReviewPlanInput): SeedReview | null {
  const order = input.orders.find(
    (candidate) =>
      candidate.customer.email === input.demoCustomer.email &&
      candidate.lifecycle.state.deliveredAt !== null &&
      candidate.lines.some((line) => line.product.seed.slug === DEMO_CUSTOMER_REVIEW.productSlug),
  );
  const line = order?.lines.find((candidate) => candidate.product.seed.slug === DEMO_CUSTOMER_REVIEW.productSlug);
  const deliveredAt = order?.lifecycle.state.deliveredAt;
  if (!line || !deliveredAt) return null;
  const createdAt = daysAfter(deliveredAt, DEMO_CUSTOMER_REVIEW.daysAfterDelivery);
  if (createdAt > input.now) return null;
  return { product: line.product, customer: input.demoCustomer, text: DEMO_CUSTOMER_REVIEW.text, status: ReviewStatus.PUBLISHED, createdAt };
}

function rejectedReview(silent: readonly Purchase[], now: Date): SeedReview | null {
  const purchase = silent.find(
    (candidate) =>
      candidate.product.seed.slug === REJECTED_REVIEW.productSlug &&
      daysAfter(candidate.deliveredAt, REJECTED_REVIEW_DELAY_DAYS) <= now,
  );
  if (!purchase) return null;
  return {
    product: purchase.product,
    customer: purchase.customer,
    text: REJECTED_REVIEW.text,
    status: ReviewStatus.REJECTED,
    createdAt: daysAfter(purchase.deliveredAt, REJECTED_REVIEW_DELAY_DAYS),
  };
}

function markNewestPending(reviews: readonly SeedReview[]): SeedReview[] {
  const newest = new Set(
    [...reviews].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, PENDING_REVIEW_COUNT),
  );
  return reviews.map((review) => (newest.has(review) ? { ...review, status: ReviewStatus.PENDING } : review));
}

/** Every seeded review, oldest first. */
export function planReviews(input: ReviewPlanInput, rng: Rng): SeedReview[] {
  assertKnownSlugs(input.catalog);
  const { writers, silent } = splitByWriters(deliveredPurchases(input.orders, input.demoCustomer.email), input.now, rng);
  const reviews = markNewestPending(assignTexts(writers, rng));
  const extras = [demoCustomerReview(input), rejectedReview(silent, input.now)].filter(
    (review): review is SeedReview => review !== null,
  );
  return [...reviews, ...extras].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

function reviewRow(review: SeedReview): Prisma.ReviewCreateManyInput {
  const { rating, title, body } = review.text;
  const checked = reviewInputSchema.safeParse({ productId: review.product.id, rating, title, body });
  if (!checked.success) throw new Error(`Review "${title}" would be refused by the review form: ${checked.error.message}`);
  if (!review.customer.userId) throw new Error(`Review "${title}" has no account behind it.`);
  return {
    id: seedId("review", `${review.product.seed.slug}:${review.customer.email}`),
    productId: review.product.id,
    userId: review.customer.userId,
    authorName: authorName(review.customer),
    rating,
    title,
    body,
    isVerifiedPurchase: true,
    status: review.status,
    createdAt: review.createdAt,
    updatedAt: review.createdAt,
  };
}

export function buildReviewRows(reviews: readonly SeedReview[]): Prisma.ReviewCreateManyInput[] {
  return reviews.map(reviewRow);
}

/** Product.ratingAverage and ratingCount from the published reviews, as summarizeRatings computes them. */
export function ratingsByProduct(reviews: readonly SeedReview[]): Map<string, { average: number; count: number }> {
  const ratings = new Map<string, number[]>();
  for (const review of reviews) {
    if (review.status !== ReviewStatus.PUBLISHED) continue;
    ratings.set(review.product.id, [...(ratings.get(review.product.id) ?? []), review.text.rating]);
  }
  return new Map(
    [...ratings].map(([productId, stars]) => {
      const summary = summarizeRatings(stars.map((rating) => ({ rating, count: 1 })));
      return [productId, { average: summary.average, count: summary.count }];
    }),
  );
}
