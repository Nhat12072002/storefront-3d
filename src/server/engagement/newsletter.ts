import "server-only";

import { io } from "next/cache";

import { db } from "@/lib/db";
import { toFieldErrors } from "@/lib/validation/address";
import { newsletterSchema } from "@/lib/validation/engagement";
import { fail, ok, type ActionResult } from "@/types/action";

/**
 * One confirmation for every outcome. A new address, an address that is already subscribed and one
 * that had unsubscribed all read the same, so the form cannot be used to test who is on the list.
 */
export const NEWSLETTER_CONFIRMATION = "Thanks. You are on the list.";

/**
 * Add an address to the newsletter. Subscribing twice is fine, and subscribing again after
 * unsubscribing clears `unsubscribedAt`.
 *
 * @param source where the sign-up came from ("footer", "home", "checkout"); unknown values are stored as null
 */
export async function subscribeToNewsletter(email: string, source: string | null = null): Promise<ActionResult> {
  const parsed = newsletterSchema.safeParse({ email, source });
  if (!parsed.success) {
    return fail("VALIDATION", "Enter a valid email address.", toFieldErrors(parsed.error));
  }

  // A write path: keep it out of any prerender, like every uncached read (docs/CONVENTIONS.md section 4).
  await io();
  // A single upsert is one atomic statement: two submits of the same address cannot collide on the
  // unique index. The first source is kept on a repeat sign-up.
  await db.newsletterSubscriber.upsert({
    where: { email: parsed.data.email },
    create: { email: parsed.data.email, source: parsed.data.source },
    update: { unsubscribedAt: null },
  });
  return ok(undefined, NEWSLETTER_CONFIRMATION);
}
