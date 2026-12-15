import "server-only";

import { io } from "next/cache";

import {
  checkRoleAssignment,
  describeAccess,
  effectivePermissions,
  OWNER_ROLE_ID,
  type AccessDescription,
  type ActorAccess,
  type TargetAccount,
} from "@/domain/access";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import type { StaffSession } from "@/types/access";

/**
 * The "Your access" panel of the overview: the role the signed-in staff member holds, what it lets
 * them do, and who can change it. Any staff role may read its own access; nothing here describes
 * anyone else's beyond a name.
 */

/** The panel names this many people at most: enough to reach someone, not a staff directory. */
export const ACCESS_CONTACT_LIMIT = 3;

/** Someone who can change the viewer's access. Names only: no email, no role. */
export interface AccessContact {
  id: string;
  name: string;
}

/** An active staff member as the contact rule reads them. */
export interface AccessContactCandidate extends ActorAccess {
  name: string;
}

export interface YourAccess {
  roleName: string;
  /** The role's stored description; empty for a role made without one. */
  description: string;
  access: AccessDescription;
  contacts: AccessContact[];
}

/**
 * Who of `candidates` could change the viewer's access: the rules of a role change
 * (src/domain/access/rules.ts) decide, so the panel never names someone the admin would refuse.
 * That means holding users.assign_role and outranking the viewer: an Owner for anyone, otherwise
 * a set strictly above the viewer's. Owners first, then by name; at most `limit`. Pure, so the order
 * is tested without the database.
 */
export function rankAccessContacts(
  viewer: TargetAccount,
  candidates: readonly AccessContactCandidate[],
  limit: number = ACCESS_CONTACT_LIMIT,
): AccessContact[] {
  return candidates
    .filter((candidate) => candidate.permissions.includes("users.assign_role"))
    .filter((candidate) => checkRoleAssignment(candidate, viewer, null).ok)
    .sort(
      (a, b) =>
        Number(b.isOwner) - Number(a.isOwner) || a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId),
    )
    .slice(0, limit)
    .map((candidate) => ({ id: candidate.userId, name: candidate.name }));
}

/** Every active staff member but the viewer, with their effective keys. Staff lists stay short. */
async function readCandidates(viewerId: string): Promise<AccessContactCandidate[]> {
  const members = await db.staffMember.findMany({
    where: { userId: { not: viewerId }, user: { disabledAt: null } },
    select: {
      userId: true,
      roleId: true,
      staffRole: { select: { permissions: true } },
      user: { select: { firstName: true, lastName: true } },
    },
  });
  return members.map((member) => ({
    userId: member.userId,
    roleId: member.roleId,
    isOwner: member.roleId === OWNER_ROLE_ID,
    permissions: effectivePermissions(member.roleId, member.staffRole.permissions),
    name: `${member.user.firstName} ${member.user.lastName}`.trim(),
  }));
}

async function readContacts({ user, access }: StaffSession): Promise<AccessContact[]> {
  const viewer: TargetAccount = {
    userId: user.id,
    roleId: access.roleId,
    isOwner: access.isOwner,
    permissions: access.permissions,
  };
  return rankAccessContacts(viewer, await readCandidates(user.id));
}

/**
 * Up to three active staff who can change the signed-in staff member's access, Owners first. Empty
 * for the only active Owner: nobody else can. Request-time: render the caller under <Suspense>.
 */
export async function getAccessContacts(): Promise<AccessContact[]> {
  const staff = await requireStaff();
  await io();
  return readContacts(staff);
}

/**
 * The signed-in staff member's role, what it lets them do area by area, and who to ask for more.
 * The role's name and keys come from the session the page was checked with; its description and
 * the contacts are read now.
 */
export async function getYourAccess(): Promise<YourAccess> {
  const staff = await requireStaff();
  await io();
  const [role, contacts] = await Promise.all([
    db.staffRole.findUnique({ where: { id: staff.access.roleId }, select: { description: true } }),
    readContacts(staff),
  ]);
  return {
    roleName: staff.access.roleName,
    description: role?.description ?? "",
    access: describeAccess(staff.access.permissions),
    contacts,
  };
}
