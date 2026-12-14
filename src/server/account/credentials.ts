import "server-only";

import type { z } from "zod";

import { destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { SESSION_USER_SELECT, toSessionUser } from "@/lib/auth/session-user";
import { db } from "@/lib/db";
import type { SignUpInput, signInSchema } from "@/lib/validation/account";
import { clearQuoteSelection, clearVisitorToken, isUniqueConstraintViolation } from "@/server/cart";
import { forgetPlacedOrder } from "@/server/checkout";
import type { SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";

import { checkRateLimits } from "./rate-limits";
import { startCustomerSession } from "./session-start";

/**
 * One answer for an unknown email, a wrong password and a disabled account, so the form never reveals
 * who has an account or what state it is in.
 */
export const INVALID_CREDENTIALS_MESSAGE = "That email and password do not match. Check both and try again.";
export const EMAIL_TAKEN_MESSAGE = "An account already uses this email. Sign in, or reset the password if you forgot it.";

export type SignInInput = z.infer<typeof signInSchema>;

/** The account just signed in, and whether its password was set by someone else. */
export type SignedInUser = SessionUser & { mustChooseNewPassword: boolean };

/**
 * Check an email and password and, when they match, sign the customer in on this browser (session,
 * guest cart and wishlist merged). Rate limited per client and per email address. A disabled account
 * gets the answer of a wrong password, and only after the password check, so neither the words nor
 * the timing tell it apart: no session, and no sign-in time. So does an account that an admin disabled
 * or gave a new password while the password was being checked: the session is stored only if the
 * account is still as checked (startCustomerSession). The answer says whether someone else set
 * the password (`mustChooseNewPassword`), so the caller can send a staff member to choose their own
 * instead of to an admin page that would only redirect there. Server Actions only.
 */
export async function signInWithPassword(input: SignInInput): Promise<ActionResult<SignedInUser>> {
  const limited = await checkRateLimits([
    { limit: "signInPerIp", subject: "ip" },
    { limit: "signInPerEmail", subject: input.email },
  ]);
  if (limited) return limited;

  const account = await db.user.findUnique({
    where: { email: input.email },
    select: { ...SESSION_USER_SELECT, passwordHash: true, disabledAt: true, passwordChangeRequired: true },
  });
  // verifyPassword runs a dummy comparison for a missing account, so both failures take as long.
  const isMatch = await verifyPassword(input.password, account?.passwordHash ?? null);
  if (!account || !isMatch || account.disabledAt !== null) return fail("UNAUTHENTICATED", INVALID_CREDENTIALS_MESSAGE);

  if (!(await startCustomerSession(account.id, account.passwordHash))) return fail("UNAUTHENTICATED", INVALID_CREDENTIALS_MESSAGE);
  // The hash and the status were selected for the checks above; the answer carries the session's fields
  // and the password flag, never the hash.
  return ok({ ...toSessionUser(account), mustChooseNewPassword: account.passwordChangeRequired });
}

/**
 * Create a customer account and sign it in on this browser. An address that is already registered
 * comes back as CONFLICT on the email field. Rate limited per client. Server Actions only.
 */
export async function registerCustomer(input: SignUpInput): Promise<ActionResult<SessionUser>> {
  const limited = await checkRateLimits([{ limit: "signUpPerIp", subject: "ip" }]);
  if (limited) return limited;

  // Hash first: a taken address then answers in the same time as a new one.
  const passwordHash = await hashPassword(input.password);
  let user: SessionUser;
  try {
    user = await db.user.create({
      data: {
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        marketingOptIn: input.marketingOptIn,
      },
      select: SESSION_USER_SELECT,
    });
  } catch (error) {
    if (!isUniqueConstraintViolation(error)) throw error;
    return fail("CONFLICT", EMAIL_TAKEN_MESSAGE, { email: [EMAIL_TAKEN_MESSAGE] });
  }

  // Only an admin acting on the account in this very instant could leave it without a session: the
  // account exists either way, and the page it goes to next asks it to sign in.
  await startCustomerSession(user.id, passwordHash);
  return ok(user);
}

/**
 * Sign this browser out: the session row and cookie go, and so do the cart and wishlist cookies, which
 * point at the account's lists (they are never shown signed out; the next guest starts fresh lists).
 * The browser also forgets the last order it placed and where the cart was estimated to (a postal
 * code): on a shared computer the next person starts with neither.
 */
export async function endCustomerSession(): Promise<void> {
  await destroySession();
  await clearVisitorToken("cart");
  await clearVisitorToken("wishlist");
  await forgetPlacedOrder();
  await clearQuoteSelection();
}
