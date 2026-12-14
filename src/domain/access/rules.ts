/**
 * Rank, escalation and lockout rules for access writes. Pure functions over closed key sets: the
 * service reads the facts inside its lock and asks here, so the decision and the UI's hints (which
 * actions to disable, and why) come from one place.
 *
 * The rules, in the order they are checked:
 * - nobody acts on their own account from the admin (account settings cover self-service);
 * - only Owners act on Owners, and only Owners give or take the Owner role;
 * - everyone else acts only strictly below themselves: on accounts, and on roles they assign,
 *   create or edit (before and after the edit), so no one grants a key they lack or makes a peer;
 * - nobody edits or deletes the role they hold, and the Owner role is fixed for everyone;
 * - a role is deleted only without members, and a staff account only after its role is removed.
 *
 * The permission each write needs (users.disable, roles.manage, …) is checked first, by authorize.
 */
import type { UserAction } from "@/types/access";

import { OWNER_ROLE_ID, closePermissions, type Permission } from "./permissions";

export const DENY_REASONS = [
  "self",
  "owner_only",
  "outranked",
  "role_above_you",
  "own_role",
  "owner_role_fixed",
  "last_owner",
  "role_in_use",
  "remove_role_first",
  "wrong_password",
  "stale",
] as const;
export type DenyReason = (typeof DENY_REASONS)[number];

export type RuleResult = { ok: true } | { ok: false; reason: DenyReason };

/** The account making the change, as re-read inside the lock. */
export interface ActorAccess {
  userId: string;
  roleId: string;
  isOwner: boolean;
  /** Effective: closed, every key for the Owner. */
  permissions: readonly Permission[];
}

/** The account a change is about. A customer has no role and no keys. */
export interface TargetAccount {
  userId: string;
  roleId: string | null;
  isOwner: boolean;
  /** Effective: closed, every key for the Owner, none for a customer. */
  permissions: readonly Permission[];
}

/** A role as it stands now. */
export interface RoleSnapshot {
  id: string;
  name: string;
  /** Effective: closed, every key for the Owner role. */
  permissions: readonly Permission[];
}

/** Account actions other than a role change, which checkRoleAssignment decides. */
export type UserAccountAction = Exclude<UserAction, "change_role">;

/** The key each account action needs, before any rule here is asked. */
export const USER_ACTION_PERMISSIONS: Readonly<Record<UserAction, Permission>> = {
  change_role: "users.assign_role",
  disable: "users.disable",
  enable: "users.disable",
  reset_password: "users.reset_password",
  sign_out: "users.sign_out",
  delete: "users.delete",
};

const ALLOWED: RuleResult = { ok: true };

function deny(reason: DenyReason): RuleResult {
  return { ok: false, reason };
}

/** Every key of `keys` is in `of`. */
export function isSubsetOf(keys: readonly Permission[], of: readonly Permission[]): boolean {
  const held = new Set(of);
  return keys.every((key) => held.has(key));
}

/** "Strictly below": a proper subset. Equal sets are peers, and peers do not act on each other. */
export function isStrictlyBelow(keys: readonly Permission[], of: readonly Permission[]): boolean {
  return isSubsetOf(keys, of) && new Set(keys).size < new Set(of).size;
}

/** Keys `after` has and `before` lacks, both closed first. */
export function addedPermissions(before: readonly Permission[], after: readonly Permission[]): Permission[] {
  const had = new Set(closePermissions(before));
  return closePermissions(after).filter((key) => !had.has(key));
}

/** The Owner outranks everyone; anyone else needs the set to sit strictly below their own. */
function isBelowActor(actor: ActorAccess, keys: readonly Permission[]): boolean {
  return actor.isOwner || isStrictlyBelow(keys, actor.permissions);
}

/** Self, Owner and rank checks shared by every action on an account. */
function checkTarget(actor: ActorAccess, target: TargetAccount): RuleResult {
  if (actor.userId === target.userId) return deny("self");
  if (target.isOwner && !actor.isOwner) return deny("owner_only");
  if (!isBelowActor(actor, target.permissions)) return deny("outranked");
  return ALLOWED;
}

/** Disable, enable, reset the password, sign out everywhere or delete. */
export function checkAccountAction(actor: ActorAccess, target: TargetAccount, action: UserAccountAction): RuleResult {
  const rank = checkTarget(actor, target);
  if (!rank.ok) return rank;
  // Deleting a staff account directly would skip the role rules; removing the role goes through them.
  if (action === "delete" && target.roleId !== null) return deny("remove_role_first");
  return ALLOWED;
}

/** Give, change or remove (`role` null) the target's staff role. The Owner floor is checked apart. */
export function checkRoleAssignment(actor: ActorAccess, target: TargetAccount, role: RoleSnapshot | null): RuleResult {
  const rank = checkTarget(actor, target);
  if (!rank.ok) return rank;
  if (role?.id === OWNER_ROLE_ID && !actor.isOwner) return deny("owner_only");
  if (role && !isBelowActor(actor, role.permissions)) return deny("role_above_you");
  return ALLOWED;
}

/** Create (`role` null) or edit a role so that it holds `next`. */
export function checkRoleSave(actor: ActorAccess, role: RoleSnapshot | null, next: readonly Permission[]): RuleResult {
  if (role?.id === OWNER_ROLE_ID) return deny("owner_role_fixed");
  if (role && role.id === actor.roleId) return deny("own_role");
  // Before and after: an edit may neither touch a role above you nor lift one to your level.
  if (role && !isBelowActor(actor, role.permissions)) return deny("role_above_you");
  if (!isBelowActor(actor, closePermissions(next))) return deny("role_above_you");
  return ALLOWED;
}

export function checkRoleDelete(actor: ActorAccess, role: RoleSnapshot, memberCount: number): RuleResult {
  if (role.id === OWNER_ROLE_ID) return deny("owner_role_fixed");
  if (role.id === actor.roleId) return deny("own_role");
  if (!isBelowActor(actor, role.permissions)) return deny("role_above_you");
  if (memberCount > 0) return deny("role_in_use");
  return ALLOWED;
}

/** At least one active Owner must remain after a demotion or a disable. */
export function checkOwnerFloor(activeOwnersAfter: number): RuleResult {
  return activeOwnersAfter >= 1 ? ALLOWED : deny("last_owner");
}

/** An access write, described well enough to decide whether it needs the actor's password. */
export type AccessWrite =
  | { kind: "create_account"; isStaff: boolean }
  | { kind: "change_role"; from: RoleSnapshot | null; to: RoleSnapshot | null }
  | { kind: "disable"; targetIsOwner: boolean }
  | { kind: "enable" }
  | { kind: "reset_password" }
  | { kind: "sign_out" }
  | { kind: "delete_account" }
  | { kind: "create_role" }
  | { kind: "save_role"; before: readonly Permission[]; after: readonly Permission[] }
  | { kind: "delete_role" };

/**
 * Step-up: the writes a stolen session must not make without the password, because they raise
 * someone's access, set a password or bring an account back. Writes that only take access away, end
 * sessions, or grant nobody (a new role has no members) go through without it.
 */
export function requiresStepUp(write: AccessWrite): boolean {
  switch (write.kind) {
    case "create_account":
      return write.isStaff;
    case "change_role": {
      const touchesOwner = write.from?.id === OWNER_ROLE_ID || write.to?.id === OWNER_ROLE_ID;
      return touchesOwner || addedPermissions(write.from?.permissions ?? [], write.to?.permissions ?? []).length > 0;
    }
    case "disable":
      return write.targetIsOwner;
    case "save_role":
      return addedPermissions(write.before, write.after).length > 0;
    case "enable":
    case "reset_password":
    case "delete_account":
      return true;
    case "sign_out":
    case "create_role":
    case "delete_role":
      return false;
  }
}
