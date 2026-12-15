/**
 * What a session read selects about its account, and the one rule for whether the session still
 * counts. Pure: the proxy, the render and request reads in ./session.ts and the account services all
 * read the same columns and decide the same way, so the proxy can never send someone to sign in
 * while a page treats them as signed in (or the reverse).
 *
 * Two selects on purpose. `SESSION_USER_SELECT` is all a `SessionUser` is, and the account profile
 * builds on it, so it must stay free of access fields: the profile goes to the browser whole.
 * `STAFF_ACCESS_SELECT` is what the server needs to decide access; it never leaves the server.
 */
import { effectivePermissions, OWNER_ROLE_ID } from "@/domain/access/permissions";
import type { Prisma } from "@/generated/prisma/client";
import type { StaffAccess } from "@/types/access";
import type { SessionUser } from "@/types/account";

/** The columns a session exposes (`SessionUser`). Never the password hash, never an access field. */
export const SESSION_USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
} as const satisfies Prisma.UserSelect;

/** Whether the account may use its sessions, and the staff role it holds (none: a customer). */
export const STAFF_ACCESS_SELECT = {
  disabledAt: true,
  passwordChangeRequired: true,
  staffMembership: { select: { staffRole: { select: { id: true, name: true, permissions: true } } } },
} as const satisfies Prisma.UserSelect;

type SessionUserRow = Prisma.UserGetPayload<{ select: typeof SESSION_USER_SELECT }>;
type StaffAccessRow = Prisma.UserGetPayload<{ select: typeof STAFF_ACCESS_SELECT }>;

/**
 * Exactly the `SessionUser` fields of a row that may carry more (a password hash, access columns),
 * so nothing else can ride along into a component's props.
 */
export function toSessionUser(row: SessionUserRow): SessionUser {
  return { id: row.id, email: row.email, firstName: row.firstName, lastName: row.lastName, role: row.role };
}

/**
 * The staff access of an account, or null for a customer. The permissions are the effective set:
 * closed under implication, unknown keys dropped, and every key for the Owner whatever its row
 * stores. Server-only data: pass components booleans or section keys, never this.
 */
export function toStaffAccess(user: StaffAccessRow): StaffAccess | null {
  const role = user.staffMembership?.staffRole;
  if (!role) return null;
  return {
    roleId: role.id,
    roleName: role.name,
    isOwner: role.id === OWNER_ROLE_ID,
    permissions: effectivePermissions(role.id, role.permissions),
    mustChangePassword: user.passwordChangeRequired,
  };
}

/**
 * The single validity rule of every session read: unexpired, and the account not disabled. A
 * disabled account's session is dead even before the disabling transaction's cleanup reaches it.
 */
export function isSessionUsable(
  session: { expiresAt: Date; user: { disabledAt: Date | null } },
  now: number,
): boolean {
  return session.expiresAt.getTime() > now && session.user.disabledAt === null;
}
