/**
 * The admin's engagement area (reviews, contact messages, newsletter): the URL state of its three
 * lists and the input of its status changes. Pure, so the pages, the export route, the actions and
 * the services parse the same way.
 */
import { z } from "zod";

import { defineAdminList } from "@/components/admin/kit/list-query";
import { routes } from "@/config/routes";
import { MAX_RATING, MIN_RATING } from "@/domain/catalog/rating";
import { ContactStatus, ReviewStatus } from "@/generated/prisma/enums";
import { CONTACT_TOPICS, NEWSLETTER_SOURCES } from "@/lib/validation/engagement";
import { isValidEntityId } from "@/lib/validation/review";

const CONTACT_TOPIC_VALUES = CONTACT_TOPICS.map((topic) => topic.value);

/**
 * Reviews, pending first: the default sort is the status, and the statuses sort PENDING, PUBLISHED,
 * REJECTED both as SQLite text and in a PostgreSQL enum (declaration order), so the moderation queue
 * leads without a special case.
 */
export const REVIEW_LIST = defineAdminList({
  path: routes.adminReviews(),
  sorts: { status: "asc", date: "desc", rating: "desc" },
  defaultSort: "status",
  filters: {
    status: z.enum(ReviewStatus),
    rating: z.coerce.number().int().min(MIN_RATING).max(MAX_RATING),
  },
});
export type ReviewListQuery = ReturnType<typeof REVIEW_LIST.parse>;

/** The inbox. Without a status filter it shows what is still in play (new and read), never the archive. */
export const MESSAGE_LIST = defineAdminList({
  path: routes.adminMessages(),
  sorts: { received: "desc" },
  defaultSort: "received",
  filters: {
    status: z.enum(ContactStatus),
    topic: z.enum(CONTACT_TOPIC_VALUES),
  },
});
export type MessageListQuery = ReturnType<typeof MESSAGE_LIST.parse>;

/** A subscriber is subscribed until `unsubscribedAt` is set. */
export const SUBSCRIBER_STATUSES = ["subscribed", "unsubscribed"] as const;
export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number];

/** The source filter's value for sign-ups that recorded no source (the column is null). */
export const UNKNOWN_SOURCE_FILTER = "none";

export const SUBSCRIBER_LIST = defineAdminList({
  path: routes.adminNewsletter(),
  sorts: { subscribed: "desc" },
  defaultSort: "subscribed",
  filters: {
    status: z.enum(SUBSCRIBER_STATUSES),
    source: z.enum([...NEWSLETTER_SOURCES, UNKNOWN_SOURCE_FILTER]),
  },
});
export type SubscriberListQuery = ReturnType<typeof SUBSCRIBER_LIST.parse>;

/**
 * The CSV export of the subscriber list as searched, filtered and sorted on screen. The page and the
 * page size are left out: the export holds every matching address.
 */
export function subscriberExportHref(query: SubscriberListQuery): string {
  const listHref = SUBSCRIBER_LIST.href(query, { page: 1, perPage: SUBSCRIBER_LIST.pageSizes[0] });
  return `${routes.adminNewsletterExport()}${listHref.slice(SUBSCRIBER_LIST.path.length)}`;
}

/**
 * What the audit trail keeps of an export's filters (`data.exported`): the status and source as set,
 * and `search: "yes"` when a search narrowed the list. Never the search text: it is usually an email
 * address, and an audit row's details hold no one's email, so erasing a person reaches every copy.
 */
export function subscriberExportFilters(query: SubscriberListQuery): Record<string, string> {
  const filters: Record<string, string> = {};
  if (query.q) filters.search = "yes";
  if (query.filters.status) filters.status = query.filters.status;
  if (query.filters.source) filters.source = query.filters.source;
  return filters;
}

/** A record id from a client: the shape of a cuid, so junk never reaches a query. */
function recordIdSchema(record: string) {
  return z.string(`This ${record} does not exist.`).trim().refine(isValidEntityId, `This ${record} does not exist.`);
}

export const reviewIdSchema = recordIdSchema("review");
export const messageIdSchema = recordIdSchema("message");
export const subscriberIdSchema = recordIdSchema("subscriber");

const MALFORMED_CHANGE_MESSAGE = "This change could not be made.";

/**
 * A moderation change. `from` makes it conditional: the change applies only while the review still
 * has that status. An undo sends the status it is undoing, so it never overwrites a change made
 * meanwhile (another tab, another admin).
 */
export const reviewStatusChangeSchema = z.object(
  {
    reviewId: reviewIdSchema,
    status: z.enum(ReviewStatus, "Choose a review status."),
    from: z.enum(ReviewStatus, "Choose a review status.").optional(),
  },
  { error: MALFORMED_CHANGE_MESSAGE },
);
export type ReviewStatusChange = z.input<typeof reviewStatusChangeSchema>;

export const messageStatusChangeSchema = z.object(
  {
    messageId: messageIdSchema,
    status: z.enum(ContactStatus, "Choose a message status."),
  },
  { error: MALFORMED_CHANGE_MESSAGE },
);
export type MessageStatusChange = z.infer<typeof messageStatusChangeSchema>;

/** The message of a refused change, for a toast or a dialog: these changes have no form fields to mark. */
export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? MALFORMED_CHANGE_MESSAGE;
}
