import "server-only";

import { io } from "next/cache";
import { redirect } from "next/navigation";

import { routes } from "@/config/routes";
import { createSession, hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { destroyAllSessions } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type { ChangePasswordInput, ProfileInput } from "@/lib/validation/account";
import type { AccountProfileDTO, AccountSecurityDTO, SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";

import { profileSelect, toProfileDTO } from "./mappers";
import { checkRateLimits } from "./rate-limits";

const WRONG_PASSWORD_MESSAGE = "That is not your current password.";

/**
 * The signed-in customer's profile. Signed out: redirects to sign-in, back to `returnTo` afterwards.
 * Request-time: render the caller inside `<Suspense>`.
 */
export async function getAccountProfile(returnTo: string = routes.accountSettings()): Promise<AccountProfileDTO> {
  const user = await requireUser(returnTo);
  await io();
  const row = await db.user.findUnique({ where: { id: user.id }, select: profileSelect });
  // A session outlives its account only between a deletion and the next request: send them to sign in.
  if (!row) redirect(routes.signIn(returnTo));
  return toProfileDTO(row);
}

/** Sessions and last sign-in of the signed-in customer. Request-time: render inside `<Suspense>`. */
export async function getAccountSecurity(): Promise<AccountSecurityDTO> {
  const user = await requireUser(routes.accountSettings());
  await io();
  const [activeSessionCount, row] = await Promise.all([
    db.session.count({ where: { userId: user.id, expiresAt: { gt: new Date() } } }),
    db.user.findUnique({ where: { id: user.id }, select: { lastLoginAt: true } }),
  ]);
  return { activeSessionCount, lastSignInAt: row?.lastLoginAt?.toISOString() ?? null };
}

/** Update name, phone and the marketing choice. The sign-in email is not changed here. */
export async function updateProfile(user: SessionUser, input: ProfileInput): Promise<ActionResult<AccountProfileDTO>> {
  const row = await db.user.update({
    where: { id: user.id },
    data: {
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      marketingOptIn: input.marketingOptIn,
    },
    select: profileSelect,
  });
  return ok(toProfileDTO(row), "Your details are saved.");
}

/**
 * Replace the password after checking the current one (rate limited per account). Every other device
 * is signed out; this browser gets a fresh session so it stays signed in. Server Actions only.
 */
export async function changePassword(user: SessionUser, input: ChangePasswordInput): Promise<ActionResult> {
  const limited = await checkRateLimits([{ limit: "passwordChangePerUser", subject: user.id }]);
  if (limited) return limited;

  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  const isMatch = await verifyPassword(input.currentPassword, row?.passwordHash ?? null);
  if (!isMatch) return fail("VALIDATION", WRONG_PASSWORD_MESSAGE, { currentPassword: [WRONG_PASSWORD_MESSAGE] });

  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.newPassword) } });
  await destroyAllSessions(user.id);
  await createSession(user.id);
  return ok(undefined, "Password changed. Any other device you used is now signed out.");
}

/** End every session of the account except a fresh one for this browser. Server Actions only. */
export async function signOutOtherDevices(user: SessionUser): Promise<ActionResult> {
  await destroyAllSessions(user.id);
  await createSession(user.id);
  return ok(undefined, "Every other device is signed out.");
}
