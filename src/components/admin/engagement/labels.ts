/**
 * How the engagement pages word their states, and the options of their filters. One state is worded
 * one way everywhere: in the badge, the filter and the chip it leaves behind.
 */
import type { FilterOption, StatusTone } from "@/components/admin/kit";
import { MAX_RATING, MIN_RATING } from "@/domain/catalog/rating";
import { ContactStatus, ReviewStatus } from "@/generated/prisma/enums";
import { SUBSCRIBER_STATUSES, UNKNOWN_SOURCE_FILTER, type SubscriberStatus } from "@/lib/validation/admin/engagement";
import {
  CONTACT_TOPICS,
  NEWSLETTER_SOURCES,
  type ContactTopic,
  type NewsletterSource,
} from "@/lib/validation/engagement";

export const REVIEW_STATUS_LABELS: Readonly<Record<ReviewStatus, string>> = {
  PENDING: "Pending",
  PUBLISHED: "Published",
  REJECTED: "Rejected",
};

/** Pending waits on the admin (amber), published is done (green), rejected is stopped (quiet). */
export const REVIEW_STATUS_TONES: Readonly<Record<ReviewStatus, StatusTone>> = {
  PENDING: "warning",
  PUBLISHED: "positive",
  REJECTED: "neutral",
};

export const CONTACT_STATUS_LABELS: Readonly<Record<ContactStatus, string>> = {
  NEW: "New",
  READ: "Read",
  ARCHIVED: "Archived",
};

/** New is the highlighted state of an inbox; read and archived are quiet. */
export const CONTACT_STATUS_TONES: Readonly<Record<ContactStatus, StatusTone>> = {
  NEW: "accent",
  READ: "neutral",
  ARCHIVED: "neutral",
};

export const SUBSCRIBER_STATUS_LABELS: Readonly<Record<SubscriberStatus, string>> = {
  subscribed: "Subscribed",
  unsubscribed: "Unsubscribed",
};

const NEWSLETTER_SOURCE_LABELS: Readonly<Record<NewsletterSource, string>> = {
  footer: "Footer",
  home: "Home page",
  checkout: "Checkout",
};

const UNKNOWN_SOURCE_LABEL = "Not recorded";

/**
 * The topics as the admin names them. The contact form's wording ("An order") answers the question
 * the form asks; over a message, and in the filter, a topic reads as a name.
 */
const CONTACT_TOPIC_LABELS: Readonly<Record<ContactTopic, string>> = {
  order: "Order",
  product: "Product advice",
  returns: "Returns and warranty",
  other: "Other",
};

function isContactTopic(value: string): value is ContactTopic {
  return CONTACT_TOPICS.some((entry) => entry.value === value);
}

/** A topic the form no longer offers prints as stored. */
export function topicLabel(topic: string): string {
  return isContactTopic(topic) ? CONTACT_TOPIC_LABELS[topic] : topic;
}

function isNewsletterSource(value: string): value is NewsletterSource {
  return NEWSLETTER_SOURCES.some((source) => source === value);
}

/** The column allows any text; a source the sign-up forms no longer send prints as stored. */
export function sourceLabel(source: string | null): string {
  if (source === null) return UNKNOWN_SOURCE_LABEL;
  return isNewsletterSource(source) ? NEWSLETTER_SOURCE_LABELS[source] : source;
}

export const REVIEW_STATUS_OPTIONS: readonly FilterOption[] = Object.values(ReviewStatus).map((status) => ({
  value: status,
  label: REVIEW_STATUS_LABELS[status],
}));

/** Highest first: the order a shopper reads stars in. */
export const RATING_OPTIONS: readonly FilterOption[] = Array.from({ length: MAX_RATING - MIN_RATING + 1 }, (_, index) => {
  const stars = MAX_RATING - index;
  return { value: String(stars), label: stars === 1 ? "1 star" : `${stars} stars` };
});

export const CONTACT_STATUS_OPTIONS: readonly FilterOption[] = Object.values(ContactStatus).map((status) => ({
  value: status,
  label: CONTACT_STATUS_LABELS[status],
}));

export const CONTACT_TOPIC_OPTIONS: readonly FilterOption[] = CONTACT_TOPICS.map((topic) => ({
  value: topic.value,
  label: CONTACT_TOPIC_LABELS[topic.value],
}));

export const SUBSCRIBER_STATUS_OPTIONS: readonly FilterOption[] = SUBSCRIBER_STATUSES.map((status) => ({
  value: status,
  label: SUBSCRIBER_STATUS_LABELS[status],
}));

export const SOURCE_OPTIONS: readonly FilterOption[] = [
  ...NEWSLETTER_SOURCES.map((source) => ({ value: source, label: NEWSLETTER_SOURCE_LABELS[source] })),
  { value: UNKNOWN_SOURCE_FILTER, label: UNKNOWN_SOURCE_LABEL },
];
