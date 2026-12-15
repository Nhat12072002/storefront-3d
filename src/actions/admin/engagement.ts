"use server";

import { refresh, updateTag } from "next/cache";

import { refused } from "@/actions/admin/refused";
import type { ContactStatus, ReviewStatus } from "@/generated/prisma/enums";
import { authorize } from "@/lib/auth";
import {
  firstIssueMessage,
  messageIdSchema,
  messageStatusChangeSchema,
  reviewStatusChangeSchema,
  subscriberIdSchema,
} from "@/lib/validation/admin/engagement";
import {
  markMessageRead,
  removeNewsletterSubscriber,
  setMessageStatus,
  setReviewStatus,
  type MessageStatusResult,
} from "@/server/admin";
import { CacheTags, productTags } from "@/server/cache-tags";
import { fail, ok, type ActionResult } from "@/types/action";

/*
 * The engagement actions: review moderation, the inbox and the newsletter list. Each one checks its
 * permission before it reads its input (`reviews.moderate`, `messages.manage`, `newsletter.manage`;
 * a role without it is refused and its page re-rendered without the control), validates the ids and
 * statuses it is sent, and never trusts them further than the service's own lookup.
 *
 * The inbox, the subscriber list and the navigation's counts (new messages, reviews to moderate) are
 * request-time reads, never cached: re-rendering the route is what brings them up to date. `updateTag`
 * does that as a side effect; where no store cache changes, `refresh()` does it alone.
 */

/**
 * Publish, reject or return a review to pending. A change expires everything the store reads about
 * the product: its reviews and rating summary, its page, and every listing that prints its rating, so
 * the average and the count follow at once. `previous` is the status the change replaced, which is
 * what an undo sends back, with `from` set to the status it is undoing.
 */
export async function setReviewStatusAction(input: {
  reviewId: string;
  status: ReviewStatus;
  from?: ReviewStatus;
}): Promise<ActionResult<{ status: ReviewStatus; previous: ReviewStatus; changed: boolean }>> {
  const auth = await authorize("reviews.moderate");
  if (!auth.ok) return refused(auth);
  const parsed = reviewStatusChangeSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", firstIssueMessage(parsed.error));

  const result = await setReviewStatus(parsed.data);
  if (!result.ok) {
    // A review deleted or changed meanwhile: re-render the list so the row shows where it stands.
    if (result.error.code === "NOT_FOUND" || result.error.code === "CONFLICT") refresh();
    return result;
  }
  const { status, previous, changed, productId, productSlug } = result.data;
  if (changed) {
    updateTag(CacheTags.reviews(productId));
    productTags(productSlug).forEach((tag) => updateTag(tag));
  } else {
    // Nothing was written, yet the page may be showing an older status (another admin's change).
    refresh();
  }
  return ok({ status, previous, changed }, result.message);
}

/** Mark a message read or unread, archive it or restore it to the inbox. */
export async function setMessageStatusAction(input: {
  messageId: string;
  status: ContactStatus;
}): Promise<ActionResult<MessageStatusResult>> {
  const auth = await authorize("messages.manage");
  if (!auth.ok) return refused(auth);
  const parsed = messageStatusChangeSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", firstIssueMessage(parsed.error));

  const result = await setMessageStatus(parsed.data);
  refresh();
  return result;
}

/**
 * Called by the message page once it has rendered in the browser: opening a message marks it read,
 * while the GET that rendered it writes nothing. Only a NEW message changes, and only for someone
 * who handles messages: the page does not call it for a role that may only read them, so a Viewer's
 * visit leaves the message new for whoever answers it.
 */
export async function markMessageReadAction(messageId: string): Promise<ActionResult<{ changed: boolean }>> {
  const auth = await authorize("messages.manage");
  if (!auth.ok) return refused(auth);
  const parsed = messageIdSchema.safeParse(messageId);
  if (!parsed.success) return fail("VALIDATION", firstIssueMessage(parsed.error));

  const result = await markMessageRead(parsed.data);
  if (result.ok && result.data.changed) refresh();
  return result;
}

/** Take an address off the newsletter list for good. */
export async function removeNewsletterSubscriberAction(subscriberId: string): Promise<ActionResult<{ email: string }>> {
  const auth = await authorize("newsletter.manage");
  if (!auth.ok) return refused(auth);
  const parsed = subscriberIdSchema.safeParse(subscriberId);
  if (!parsed.success) return fail("VALIDATION", firstIssueMessage(parsed.error));

  const result = await removeNewsletterSubscriber(parsed.data);
  refresh();
  return result;
}
