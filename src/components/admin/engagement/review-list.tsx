import Link from "next/link";

import {
  AdminListSkeleton,
  DataTable,
  EmptyState,
  FilterBar,
  formatCount,
  ListFooter,
  StatusBadge,
  type CountNoun,
  type DataTableColumn,
  type FilterSelect,
  type RawSearchParams,
} from "@/components/admin/kit";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { can } from "@/domain/access/can";
import { MAX_RATING } from "@/domain/catalog/rating";
import { ReviewStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth";
import { REVIEW_LIST, type ReviewListQuery } from "@/lib/validation/admin/engagement";
import { countPendingReviews, listAdminReviews, type AdminReviewRow } from "@/server/admin";

import { excerpt, formatAdminDate } from "./format";
import {
  RATING_OPTIONS,
  REVIEW_STATUS_LABELS,
  REVIEW_STATUS_OPTIONS,
  REVIEW_STATUS_TONES,
} from "./labels";
import { ReviewActions } from "./review-actions";
import { ReviewNoteLine } from "./review-note";

const REVIEW_NOUN: CountNoun = { one: "review", other: "reviews" };

/** More characters than the two lines the preview shows: the CSS clamp draws the ellipsis. */
const PREVIEW_LENGTH = 280;

/** A link inside a cell: ink, underlined on hover, like the row links; 44 px tall to hit. */
const CELL_LINK_CLASSES =
  "inline-flex min-h-11 items-center text-fg underline decoration-line-strong underline-offset-[0.22em] transition-[text-decoration-color] duration-base hover:decoration-current";

const SELECTS: readonly FilterSelect<"status" | "rating">[] = [
  { name: "status", label: "Status", allLabel: "All statuses", options: REVIEW_STATUS_OPTIONS },
  { name: "rating", label: "Rating", allLabel: "All ratings", options: RATING_OPTIONS },
];

/**
 * The row header: short, because a screen reader repeats it on every move down a column. The title,
 * or the author for a review without one.
 */
function ReviewName({ review }: { review: AdminReviewRow }) {
  return <span className="font-medium text-fg">{review.title.trim() || review.authorName}</span>;
}

/** What the review says, clamped to two lines, and who wrote it. */
function ReviewText({ review }: { review: AdminReviewRow }) {
  return (
    <span className="flex flex-col gap-1 py-0.5">
      <span className="line-clamp-2 text-fg-muted">{excerpt(review.body, PREVIEW_LENGTH)}</span>
      <span className="mt-1 type-label text-fg-muted">
        {review.authorName}
        {review.isVerifiedPurchase ? <span className="text-accent"> · Verified purchase</span> : null}
      </span>
    </span>
  );
}

/** The store's page for an active product, opened at its reviews; other products have no page there. */
function ProductCell({ product }: { product: AdminReviewRow["product"] }) {
  if (!product.isInStore) {
    return (
      <span className="flex flex-col gap-1">
        <span>{product.name}</span>
        <span className="type-label text-fg-muted">Not in the store</span>
      </span>
    );
  }
  return (
    <Link href={`${routes.product(product.slug)}#reviews`} className={CELL_LINK_CLASSES}>
      {product.name}
    </Link>
  );
}

function RatingFigure({ rating }: { rating: number }) {
  return (
    <>
      <span className="sr-only">
        {rating} out of {MAX_RATING}
      </span>
      <span aria-hidden="true" className="text-fg">
        {rating}
        <span className="text-fg-muted">/{MAX_RATING}</span>
      </span>
    </>
  );
}

const COLUMNS: readonly DataTableColumn<AdminReviewRow>[] = [
  {
    key: "review",
    header: "Review",
    isRowHeader: true,
    cell: (review) => <ReviewName review={review} />,
    className: "min-w-36 max-w-48 whitespace-normal",
  },
  {
    key: "text",
    header: "Text",
    cell: (review) => <ReviewText review={review} />,
    className: "min-w-60 max-w-80 whitespace-normal",
  },
  {
    key: "product",
    header: "Product",
    cell: (review) => <ProductCell product={review.product} />,
    className: "min-w-36 max-w-56 whitespace-normal",
  },
  { key: "rating", header: "Rating", sortKey: "rating", isNumeric: true, cell: (review) => <RatingFigure rating={review.rating} /> },
  {
    key: "date",
    header: "Written",
    sortKey: "date",
    cell: (review) => <time dateTime={review.createdAt}>{formatAdminDate(review.createdAt)}</time>,
  },
  {
    key: "status",
    header: "Status",
    sortKey: "status",
    cell: (review) => <StatusBadge tone={REVIEW_STATUS_TONES[review.status]}>{REVIEW_STATUS_LABELS[review.status]}</StatusBadge>,
  },
];

/** The moderation buttons: a column only for a role that may moderate (`reviews.moderate`). */
const MODERATE_COLUMN: DataTableColumn<AdminReviewRow> = {
  key: "actions",
  header: "Moderate",
  isInteractive: true,
  cell: (review) => (
    <ReviewActions
      reviewId={review.id}
      status={review.status}
      title={review.title.trim() || review.authorName}
      isInStore={review.product.isInStore}
    />
  ),
};

function isPendingOnly(query: ReviewListQuery): boolean {
  return query.filters.status === ReviewStatus.PENDING && !query.q && query.filters.rating === undefined;
}

function ReviewsEmpty({ query }: { query: ReviewListQuery }) {
  if (!REVIEW_LIST.isFiltered(query)) {
    return (
      <EmptyState
        title="No reviews yet"
        description="Reviews land here as soon as customers write them, ready to publish or reject."
      />
    );
  }
  const reset = (
    <TextLink href={REVIEW_LIST.resetHref(query)} variant="standalone">
      {isPendingOnly(query) ? "See every review" : "Clear all filters"}
    </TextLink>
  );
  if (isPendingOnly(query)) {
    return (
      <EmptyState
        label="Queue clear"
        title="Nothing is waiting for review"
        description="Every review has been published or rejected."
        action={reset}
      />
    );
  }
  return (
    <EmptyState
      title="No reviews match these filters"
      description="Try another search, or clear the filters to see every review."
      action={reset}
    />
  );
}

/**
 * The moderation list: search, status and rating filters bound to the URL, pending reviews first by
 * default, and the moderation buttons on every row, reporting into the note above the table. Reads
 * the session and the reviews, so it renders under the page's <Suspense>. It needs `reviews.view`;
 * the buttons and their note come with `reviews.moderate` only.
 */
export async function ReviewList({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const staff = await requirePermission("reviews.view");
  const canModerate = can(staff.access, "reviews.moderate");
  const query = REVIEW_LIST.parse(await searchParams);
  const result = await listAdminReviews(query);
  return (
    <>
      <FilterBar
        list={REVIEW_LIST}
        query={query}
        label="Filter reviews"
        search={{ label: "Search reviews", placeholder: "Product, author or text" }}
        selects={SELECTS}
        total={result.total}
        noun={REVIEW_NOUN}
      />
      {canModerate ? <ReviewNoteLine listKey={REVIEW_LIST.href(query)} /> : null}
      <DataTable
        caption="Reviews"
        columns={canModerate ? [...COLUMNS, MODERATE_COLUMN] : COLUMNS}
        rows={result.items}
        rowKey={(review) => review.id}
        sort={REVIEW_LIST.tableSort(query)}
        empty={<ReviewsEmpty query={query} />}
      />
      <ListFooter list={REVIEW_LIST} query={query} result={result} noun={REVIEW_NOUN} />
    </>
  );
}

/** The columns every reader of the list sees: the static shell holds nothing only some roles get. */
export function ReviewListSkeleton() {
  return <AdminListSkeleton columns={COLUMNS} label="Loading reviews" selects={SELECTS.length} />;
}

/** Beside the title: how many reviews wait for a decision. */
export async function PendingReviewsMeta() {
  await requirePermission("reviews.view");
  const pending = await countPendingReviews();
  if (pending === 0) return <StatusBadge tone="positive">Nothing pending</StatusBadge>;
  return <StatusBadge tone="warning">{`${formatCount(pending)} pending`}</StatusBadge>;
}
