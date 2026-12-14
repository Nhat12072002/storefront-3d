import "server-only";

import { io } from "next/cache";
import { redirect } from "next/navigation";

import { routes } from "@/config/routes";
import { createSession, hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { destroyAllSessions } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type { ChangePasswordInput, ProfileInput } from "@/lib/validation/account";
import { clientAddressForAudit } from "@/server/admin/access/audit";
import type { AccountProfileDTO, AccountSecurityDTO, SessionUser } from "@/types/account";
import { fail, ok, type ActionResult } from "@/types/action";

import { profileSelect, toProfileDTO } from "./mappers";
import { storeOwnPassword } from "./own-password";
import { checkRateLimits } from "./rate-limits";

const WRONG_PASSWORD_MESSAGE = "That is not your current password.";
/** An admin's password reset or disable, or a change from another device, landed while this one ran. */
export const PASSWORD_CHANGED_ELSEWHERE_MESSAGE = "Your password was changed elsewhere. Sign in again.";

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

/**
 * Sessions, last sign-in and whether a new password is due, for the signed-in customer. The flag is
 * read for the session's own account only, so the store shows it to its holder and nobody else.
 * Request-time: render inside `<Suspense>`.
 */
export async function getAccountSecurity(): Promise<AccountSecurityDTO> {
  const user = await requireUser(routes.accountSettings());
  await io();
  const [activeSessionCount, row] = await Promise.all([
    db.session.count({ where: { userId: user.id, expiresAt: { gt: new Date() } } }),
    db.user.findUnique({ where: { id: user.id }, select: { lastLoginAt: true, passwordChangeRequired: true } }),
  ]);
  return {
    activeSessionCount,
    lastSignInAt: row?.lastLoginAt?.toISOString() ?? null,
    passwordChangeRequired: row?.passwordChangeRequired ?? false,
  };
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
 * Replace the password after checking the current one (rate limited per account). The new hash, the
 * cleared `passwordChangeRequired` flag, the removal of every reset link of the account (a link asked
 * for before the change must not undo it) and, for staff, the audit row commit together. Every other
 * device is signed out; this browser signs in again with the new password, so it stays signed in.
 *
 * The change is stored only if the account still has the password that was checked, and is enabled
 * (storeOwnPassword), and this browser's new session only if it still has the new one (createSession's
 * sign-in guard): an admin's password reset or disable that lands while bcrypt runs, or just after,
 * stands. Then the answer is a conflict, and this browser keeps no session. Server Actions only.
 */
export async function changePassword(user: SessionUser, input: ChangePasswordInput): Promise<ActionResult> {
  const limited = await checkRateLimits([{ limit: "passwordChangePerUser", subject: user.id }]);
  if (limited) return limited;

  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  const isMatch = await verifyPassword(input.currentPassword, row?.passwordHash ?? null);
  if (!row || !isMatch) return fail("VALIDATION", WRONG_PASSWORD_MESSAGE, { currentPassword: [WRONG_PASSWORD_MESSAGE] });

  // Hashing and the address come first: the transaction holds its write lock for the writes only.
  const passwordHash = await hashPassword(input.newPassword);
  const ipAddress = await clientAddressForAudit();
  const isStored = await db.$transaction(async (tx) => {
    const change = { userId: user.id, passwordHash, replaces: row.passwordHash, via: "settings", ipAddress } as const;
    if (!(await storeOwnPassword(tx, change))) return false;
    await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
    return true;
  });
  if (!isStored) return fail("CONFLICT", PASSWORD_CHANGED_ELSEWHERE_MESSAGE);

  await destroyAllSessions(user.id);
  if (!(await createSession(user.id, { passwordHash }))) return fail("CONFLICT", PASSWORD_CHANGED_ELSEWHERE_MESSAGE);
  return ok(undefined, "Password changed. Any other device you used is now signed out.");
}

/** End every session of the account except a fresh one for this browser. Server Actions only. */
export async function signOutOtherDevices(user: SessionUser): Promise<ActionResult> {
  await destroyAllSessions(user.id);
  await createSession(user.id);
  return ok(undefined, "Every other device is signed out.");
}
