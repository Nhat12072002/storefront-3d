import "server-only";

import {
  DENY_MESSAGES,
  OWNER_ROLE_ID,
  PERMISSIONS,
  USER_ACTION_PERMISSIONS,
  checkAccountAction,
  checkRoleAssignment,
  diffAccess,
  effectivePermissions,
  isStrictlyBelow,
  requiresStepUp,
  type ActorAccess,
  type DenyReason,
  type Permission,
  type RoleSnapshot,
  type TargetAccount,
} from "@/domain/access";
import type { Prisma } from "@/generated/prisma/client";
import type { AccountStatus, StaffSession, UserAction, UserActionState } from "@/types/access";

/**
 * What the users services read about an account's access, and the decisions the account sheet, the
 * role-change dialog and the role sheet's members panel show before anyone presses anything. The
 * decisions come from src/domain/access/rules.ts, the same rules the services apply inside the lock,
 * so a control the sheet enables is one the service would let through, and a disabled one carries the
 * reason the service would give.
 */

/** An account with what decides who may act on it. */
export const ACCOUNT_ACCESS_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  disabledAt: true,
  passwordChangeRequired: true,
  staffMembership: {
    select: {
      roleId: true,
      assignedAt: true,
      assignedById: true,
      staffRole: { select: { name: true, permissions: true } },
    },
  },
} satisfies Prisma.UserSelect;

export type AccountAccessRow = Prisma.UserGetPayload<{ select: typeof ACCOUNT_ACCESS_SELECT }>;

/** A role with what decides who may hold it. */
export const ROLE_ACCESS_SELECT = { id: true, name: true, permissions: true } satisfies Prisma.StaffRoleSelect;
export type RoleAccessRow = Prisma.StaffRoleGetPayload<{ select: typeof ROLE_ACCESS_SELECT }>;

/** "Lan Tran". */
export function personName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`.trim();
}

export function accountStatus(account: { disabledAt: Date | null; passwordChangeRequired: boolean }): AccountStatus {
  if (account.disabledAt !== null) return "disabled";
  return account.passwordChangeRequired ? "password_due" : "active";
}

/** The signed-in staff member as the rules see them. */
export function actorAccessOf(staff: StaffSession): ActorAccess {
  return {
    userId: staff.user.id,
    roleId: staff.access.roleId,
    isOwner: staff.access.isOwner,
    permissions: staff.access.permissions,
  };
}

/** The account as the rules see it: a customer holds no role and no keys. */
export function targetAccountOf(row: AccountAccessRow): TargetAccount {
  const membership = row.staffMembership;
  if (!membership) return { userId: row.id, roleId: null, isOwner: false, permissions: [] };
  return {
    userId: row.id,
    roleId: membership.roleId,
    isOwner: membership.roleId === OWNER_ROLE_ID,
    permissions: effectivePermissions(membership.roleId, membership.staffRole.permissions),
  };
}

/** The role the account holds now, as the rules see it; null for a customer. */
export function heldRoleOf(row: AccountAccessRow): RoleSnapshot | null {
  const membership = row.staffMembership;
  if (!membership) return null;
  return {
    id: membership.roleId,
    name: membership.staffRole.name,
    permissions: effectivePermissions(membership.roleId, membership.staffRole.permissions),
  };
}

export function roleSnapshotOf(row: RoleAccessRow): RoleSnapshot {
  return { id: row.id, name: row.name, permissions: effectivePermissions(row.id, row.permissions) };
}

/** An actor may hand out a role only when it sits strictly below their own access; Owners hand out every role. */
export function roleBlockedFor(actor: ActorAccess, role: RoleSnapshot): DenyReason | null {
  if (role.id === OWNER_ROLE_ID) return actor.isOwner ? null : "owner_only";
  return actor.isOwner || isStrictlyBelow(role.permissions, actor.permissions) ? null : "role_above_you";
}

/** The words on a role the actor may not hand out. */
export const ABOVE_YOUR_ACCESS = "Above your access";

/** Whether the actor's (closed) set holds `key`. The Owner's set is every key. */
function holds(actor: ActorAccess, key: Permission): boolean {
  return actor.permissions.includes(key);
}

function blocked(reason: DenyReason): UserActionState {
  return { enabled: false, reason: DENY_MESSAGES[reason] };
}

/** How the account sheet offers each action: the rules' verdict for this actor and this account. */
export function decideUserActions(
  actor: ActorAccess,
  target: TargetAccount,
  isDisabled: boolean,
): Record<UserAction, UserActionState> {
  const decide = (action: UserAction): UserActionState => {
    if (!holds(actor, USER_ACTION_PERMISSIONS[action])) return "hidden";
    // Disable and enable share a key; the sheet offers the one that applies now.
    if (action === "disable" && isDisabled) return "hidden";
    if (action === "enable" && !isDisabled) return "hidden";
    const verdict =
      action === "change_role" ? checkRoleAssignment(actor, target, null) : checkAccountAction(actor, target, action);
    if (!verdict.ok) return blocked(verdict.reason);
    return { enabled: true, stepUp: actionNeedsStepUp(action, target) };
  };
  return {
    change_role: decide("change_role"),
    disable: decide("disable"),
    enable: decide("enable"),
    reset_password: decide("reset_password"),
    sign_out: decide("sign_out"),
    delete: decide("delete"),
  };
}

/** Step-up for an account action. A role change depends on the role chosen: its dialog asks per choice. */
function actionNeedsStepUp(action: UserAction, target: TargetAccount): boolean {
  switch (action) {
    case "change_role":
      return false;
    case "disable":
      return requiresStepUp({ kind: "disable", targetIsOwner: target.isOwner });
    case "enable":
      return requiresStepUp({ kind: "enable" });
    case "reset_password":
      return requiresStepUp({ kind: "reset_password" });
    case "sign_out":
      return requiresStepUp({ kind: "sign_out" });
    case "delete":
      return requiresStepUp({ kind: "delete_account" });
  }
}

/** One choice of the role-change dialog: a role, or no staff role (null id). */
export interface RoleChangeChoice {
  id: string | null;
  name: string;
  /** "28 of 42 permissions", or "Customer account" for no staff role. */
  summary: string;
  isCurrent: boolean;
  /** Why the actor may not choose it; null when they may. */
  blockedReason: string | null;
  /** Choosing it asks for the actor's password. */
  stepUp: boolean;
  /** Labels of the keys the account would gain and lose, money and access first. */
  gains: string[];
  losses: string[];
}

/** No staff role: the account becomes, or stays, a customer. */
export const NO_STAFF_ROLE_LABEL = "No staff role";

function permissionLabels(keys: readonly Permission[]): string[] {
  return keys.map((key) => PERMISSIONS[key].label);
}

/** Every choice of the role-change dialog for `target`, "No staff role" first, then `roles` in order. */
export function roleChangeChoices(
  actor: ActorAccess,
  target: TargetAccount,
  current: RoleSnapshot | null,
  roles: readonly RoleSnapshot[],
  totalKeys: number,
): RoleChangeChoice[] {
  const choice = (role: RoleSnapshot | null): RoleChangeChoice => {
    const isCurrent = (role?.id ?? null) === target.roleId;
    const verdict = checkRoleAssignment(actor, target, role);
    const roleReason = role ? roleBlockedFor(actor, role) : null;
    const diff = diffAccess(target.permissions, role?.permissions ?? []);
    let blockedReason: string | null = null;
    if (!isCurrent && !verdict.ok) {
      blockedReason = roleReason ? ABOVE_YOUR_ACCESS : DENY_MESSAGES[verdict.reason];
    }
    return {
      id: role?.id ?? null,
      name: role?.name ?? NO_STAFF_ROLE_LABEL,
      summary: role ? `${role.permissions.length} of ${totalKeys} permissions` : "Customer account",
      isCurrent,
      blockedReason,
      stepUp: !isCurrent && requiresStepUp({ kind: "change_role", from: current, to: role }),
      gains: permissionLabels(diff.gains),
      losses: permissionLabels(diff.losses),
    };
  };
  return [choice(null), ...roles.map(choice)];
}
