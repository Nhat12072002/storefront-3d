import "server-only";

import type { AccessEventDetails } from "@/domain/access/events";
import type { Prisma } from "@/generated/prisma/client";
import { toAccessEventRow, userTarget } from "@/server/admin/access/audit";

/** Who the holder is, for the audit row, and the staff role they hold (none: a customer). */
const HOLDER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  staffMembership: { select: { staffRole: { select: { name: true } } } },
} as const satisfies Prisma.UserSelect;

export interface OwnPasswordChange {
  userId: string;
  passwordHash: string;
  /**
   * The hash the holder's current password was checked against, when they typed it to prove who they
   * are (the settings): the account must still have it. Null for a reset link, whose claim is the proof.
   */
  replaces: string | null;
  /** Where the holder chose it: the account settings, or a reset link. */
  via: AccessEventDetails<"account.password_changed">["via"];
  /** The caller's address as the audit trail keeps it (clientAddressForAudit), read before the transaction. */
  ipAddress: string | null;
}

/**
 * Store a password the holder chose themselves, inside the caller's transaction, and return true. It
 * also clears `passwordChangeRequired`, in the same write as the hash: a password someone else set is
 * no longer in use, so the admin opens again for staff and the settings stop asking. A staff account
 * gets an `account.password_changed` row in the same transaction, so the change and its record commit
 * together; customers get none (the audit trail is about staff access). The role is read inside the
 * transaction, so an account that became staff a moment earlier is still recorded.
 *
 * The write is a compare-and-set: the account must be enabled and, with `replaces`, still have that
 * hash. Hashing the new password takes a few hundred milliseconds of bcrypt, and an admin's password
 * reset or disable (src/server/admin/access/users-write.ts) may commit meanwhile; this change must not
 * undo it. False, with nothing written, when the account changed or is gone.
 */
export async function storeOwnPassword(tx: Prisma.TransactionClient, change: OwnPasswordChange): Promise<boolean> {
  const { count } = await tx.user.updateMany({
    where: { id: change.userId, disabledAt: null, ...(change.replaces === null ? {} : { passwordHash: change.replaces }) },
    data: { passwordHash: change.passwordHash, passwordChangeRequired: false },
  });
  if (count !== 1) return false;

  const holder = await tx.user.findUniqueOrThrow({ where: { id: change.userId }, select: HOLDER_SELECT });
  const role = holder.staffMembership?.staffRole;
  if (!role) return true;

  const target = userTarget(holder);
  // The holder acts on their own account: actor and target are the same person.
  const actor = { userId: holder.id, name: target.name, email: holder.email, roleName: role.name };
  await tx.accessEvent.create({
    data: toAccessEventRow({ action: "account.password_changed", target, details: { via: change.via } }, actor, change.ipAddress),
  });
  return true;
}
