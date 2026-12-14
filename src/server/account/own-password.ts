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
  /** Where the holder chose it: the account settings, or a reset link. */
  via: AccessEventDetails<"account.password_changed">["via"];
  /** The caller's address as the audit trail keeps it (clientAddressForAudit), read before the transaction. */
  ipAddress: string | null;
}

/**
 * Store a password the holder chose themselves, inside the caller's transaction. It also clears
 * `passwordChangeRequired`, in the same write as the hash: a password someone else set is no longer
 * in use, so the admin opens again for staff and the settings stop asking. A staff account gets an
 * `account.password_changed` row in the same transaction, so the change and its record commit
 * together; customers get none (the audit trail is about staff access). The role is read inside the
 * transaction, so an account that became staff a moment earlier is still recorded.
 */
export async function storeOwnPassword(tx: Prisma.TransactionClient, change: OwnPasswordChange): Promise<void> {
  const holder = await tx.user.update({
    where: { id: change.userId },
    data: { passwordHash: change.passwordHash, passwordChangeRequired: false },
    select: HOLDER_SELECT,
  });
  const role = holder.staffMembership?.staffRole;
  if (!role) return;

  const target = userTarget(holder);
  // The holder acts on their own account: actor and target are the same person.
  const actor = { userId: holder.id, name: target.name, email: holder.email, roleName: role.name };
  await tx.accessEvent.create({
    data: toAccessEventRow({ action: "account.password_changed", target, details: { via: change.via } }, actor, change.ipAddress),
  });
}
