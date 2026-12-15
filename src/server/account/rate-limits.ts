import "server-only";

import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { fail, type ActionError } from "@/types/action";

const MINUTE_MS = 60_000;

/**
 * Attempt budgets of the account flows. Sign-in and the reset request are limited per client address
 * and per email address (a client can fake its address when the app is exposed directly, see
 * src/lib/rate-limit/client-ip.ts). The per-email budgets apply to every address alike, registered or not, so
 * hitting one reveals nothing about an account. They fail closed: when the limiter's database fails, the
 * attempt fails too.
 *
 * The staff budgets count per acting account: every access write (before its password check), the
 * password checks that confirm the risky ones, and bulk exports of personal data. They also bound the
 * refusals the audit trail records, so that trail needs no limit of its own.
 */
export const ACCOUNT_RATE_LIMITS = {
  signInPerIp: { limit: 20, windowMs: 15 * MINUTE_MS },
  signInPerEmail: { limit: 8, windowMs: 15 * MINUTE_MS },
  signUpPerIp: { limit: 6, windowMs: 60 * MINUTE_MS },
  resetRequestPerIp: { limit: 10, windowMs: 60 * MINUTE_MS },
  resetRequestPerEmail: { limit: 3, windowMs: 60 * MINUTE_MS },
  resetPerIp: { limit: 10, windowMs: 15 * MINUTE_MS },
  passwordChangePerUser: { limit: 5, windowMs: 15 * MINUTE_MS },
  accessWritesPerActor: { limit: 30, windowMs: 15 * MINUTE_MS },
  accessReauthPerUser: { limit: 10, windowMs: 15 * MINUTE_MS },
  newsletterExportPerActor: { limit: 10, windowMs: 60 * MINUTE_MS },
} as const;

export type AccountRateLimit = keyof typeof ACCOUNT_RATE_LIMITS;

/** Budgets whose refusal says what was limited; the rest say when to try again. */
const LIMIT_MESSAGES: Readonly<Partial<Record<AccountRateLimit, string>>> = {
  accessWritesPerActor: "Too many access changes. Wait a few minutes.",
  newsletterExportPerActor: "Too many exports. Try again later.",
};

export interface RateLimitCheck {
  limit: AccountRateLimit;
  /** What is counted: an email address, a user id, or "ip" for the caller's address. */
  subject: string;
}

function retryMessage(retryAfterMs: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / MINUTE_MS));
  return `Too many attempts. Try again in ${minutes === 1 ? "a minute" : `${minutes} minutes`}.`;
}

/**
 * Counts one attempt against each budget in order. Returns the RATE_LIMITED failure of the first
 * budget that is used up, or null when the attempt may go ahead.
 */
export async function checkRateLimits(checks: readonly RateLimitCheck[]): Promise<{ ok: false; error: ActionError } | null> {
  const clientIp = await getClientIp();
  for (const check of checks) {
    const subject = check.subject === "ip" ? clientIp : check.subject;
    const result = await rateLimit(`account:${check.limit}:${subject}`, ACCOUNT_RATE_LIMITS[check.limit]);
    if (!result.ok) return fail("RATE_LIMITED", LIMIT_MESSAGES[check.limit] ?? retryMessage(result.retryAfterMs));
  }
  return null;
}
