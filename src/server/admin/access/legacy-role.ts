import "server-only";

import { OWNER_ROLE_ID, legacyRoleFor } from "@/domain/access";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Keep `User.role`, the 0.3 admin flag, in step with what the account is now (src/domain/access/
 * legacy-role.ts says why it is kept). Runs inside every transaction that changes an account's
 * membership or `disabledAt`, after that change, so a rollback to 0.3.2 reads ADMIN for exactly the
 * active Owners. An account deleted in the same transaction needs nothing.
 */
export async function syncLegacyRole(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { role: true, disabledAt: true, staffMembership: { select: { roleId: true } } },
  });
  if (!user) return;
  const role = legacyRoleFor({
    isOwner: user.staffMembership?.roleId === OWNER_ROLE_ID,
    isDisabled: user.disabledAt !== null,
  });
  if (role !== user.role) await tx.user.update({ where: { id: userId }, data: { role } });
}
