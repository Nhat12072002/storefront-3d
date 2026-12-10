import "server-only";

import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { HONEYPOT_FIELD } from "@/lib/validation/engagement";

/**
 * Abuse protection for the public forms (newsletter, contact), which anyone can post to without
 * signing in: a honeypot field for naive bots and a per-address rate limit for everything else.
 */
export interface FormRateLimit {
  /** Names the counter, so the forms do not share one budget. */
  scope: string;
  /** Submissions allowed per window. */
  limit: number;
  windowMs: number;
}

export type FormGuardResult =
  | { outcome: "allowed" }
  /** The honeypot was filled in. Answer as if the submit worked, and do nothing. */
  | { outcome: "bot" }
  | { outcome: "rate_limited"; retryAfterMs: number };

const TEN_MINUTES_MS = 10 * 60 * 1000;
const MILLISECONDS_PER_MINUTE = 60 * 1000;

export const NEWSLETTER_RATE_LIMIT: FormRateLimit = { scope: "newsletter", limit: 5, windowMs: TEN_MINUTES_MS };
export const CONTACT_RATE_LIMIT: FormRateLimit = { scope: "contact", limit: 5, windowMs: TEN_MINUTES_MS };

/** Run the checks for one submission. Every attempt that reaches the rate limit counts, valid or not. */
export async function guardPublicForm(formData: FormData, limit: FormRateLimit): Promise<FormGuardResult> {
  const honeypot = formData.get(HONEYPOT_FIELD);
  if (typeof honeypot === "string" && honeypot.trim().length > 0) return { outcome: "bot" };

  const clientIp = await getClientIp();
  // Fails open: these limits throttle volume, and a fault in the limiter alone must not drop messages.
  const result = await rateLimit(`${limit.scope}:${clientIp}`, {
    limit: limit.limit,
    windowMs: limit.windowMs,
    failOpen: true,
  });
  return result.ok ? { outcome: "allowed" } : { outcome: "rate_limited", retryAfterMs: result.retryAfterMs };
}

/** Message for a visitor who hit the limit, with the wait rounded up to whole minutes. */
export function getRateLimitMessage(retryAfterMs: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / MILLISECONDS_PER_MINUTE));
  return `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}
