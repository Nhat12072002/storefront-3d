import "server-only";

import type { Prisma } from "@/generated/prisma/client";

/**
 * What an access write takes away from an account besides the change itself, inside the write's
 * transaction so the account never sits between the two (spec 4.5):
 * - sessions, when access shrinks, on disable, password reset and sign-out everywhere: the next
 *   request from those browsers is signed out, whatever any cache still shows; and on enable, so
 *   none that was stored while the account was disabled comes back with it;
 * - reset tokens, on disable and password reset: a link mailed earlier must not undo either; and on
 *   enable, for the same reason as sessions;
 * - the appearance draft, when `appearance.edit` is lost, on disable and before deleting the account
 *   (the draft has no foreign key, so nothing else removes it).
 *
 * Nothing here clears a cookie: the admin never acts on its own account, so the browser making the
 * change is never one whose session ends.
 */

export interface AccessCleanup {
  sessions?: boolean;
  resetTokens?: boolean;
  appearanceDraft?: boolean;
}

export interface AccessCleanupCounts {
  /** For the audit row: `sessionsEnded`. */
  sessionsEnded: number;
  resetTokensDeleted: number;
  draftsDeleted: number;
}

/** Everything an account holds that keeps it in: what disabling it removes. */
export const END_ALL_ACCESS: Readonly<Required<AccessCleanup>> = { sessions: true, resetTokens: true, appearanceDraft: true };

export async function endSessions(tx: Prisma.TransactionClient, userId: string): Promise<number> {
  return (await tx.session.deleteMany({ where: { userId } })).count;
}

export async function deleteResetTokens(tx: Prisma.TransactionClient, userId: string): Promise<number> {
  return (await tx.passwordResetToken.deleteMany({ where: { userId } })).count;
}

export async function deleteAppearanceDraftOf(tx: Prisma.TransactionClient, userId: string): Promise<number> {
  return (await tx.appearanceDraft.deleteMany({ where: { userId } })).count;
}

/** Remove what `what` names for `userId`, one statement after another on the transaction's connection. */
export async function cleanUpAccess(
  tx: Prisma.TransactionClient,
  userId: string,
  what: AccessCleanup,
): Promise<AccessCleanupCounts> {
  const sessionsEnded = what.sessions ? await endSessions(tx, userId) : 0;
  const resetTokensDeleted = what.resetTokens ? await deleteResetTokens(tx, userId) : 0;
  const draftsDeleted = what.appearanceDraft ? await deleteAppearanceDraftOf(tx, userId) : 0;
  return { sessionsEnded, resetTokensDeleted, draftsDeleted };
}
