import "server-only";

import { formatCountNoun } from "@/components/admin/kit/format";
import {
  OWNER_ROLE_ID,
  checkAccountAction,
  checkOwnerFloor,
  checkRoleAssignment,
  diffAccess,
  requiresStepUp,
  type AccessWrite,
  type Permission,
  type RoleSnapshot,
  type TargetAccount,
  type UserAccountAction,
} from "@/domain/access";
import type { Prisma } from "@/generated/prisma/client";
import { authorize } from "@/lib/auth";
import { generatePassword, hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import type {
  UserCreateInput,
  UserDeleteInput,
  UserPasswordResetInput,
  UserRoleChangeInput,
  UserStatusInput,
} from "@/lib/validation/admin/users";
import { CONFIRM_EMAIL_MESSAGE, USER_FIELDS } from "@/lib/validation/admin/users";
import { fail, ok, type ActionError, type ActionResult } from "@/types/action";

import { ACCOUNT_ACCESS_SELECT, ROLE_ACCESS_SELECT, heldRoleOf, personName, roleSnapshotOf, targetAccountOf } from "./accounts";
import type { AccountAccessRow } from "./accounts";
import { userTarget, type AccessAttempt, type AccessEventTarget } from "./audit";
import { END_ALL_ACCESS, cleanUpAccess, deleteAppearanceDraftOf, endSessions } from "./cleanup";
import { syncLegacyRole } from "./legacy-role";
import { NOT_ALLOWED_MESSAGE, refuseChange, withAccessChange, type AccessChangeResult, type LockedActor } from "./lock";
import { verifyActorPassword } from "./reauth";

/**
 * The users area's writes (spec 6): create an account, change its role, disable and enable it, set a
 * new password, sign it out everywhere, delete it. Each one:
 * - checks its permission (`authorize`, again: the action did too, and a service is an endpoint of its own);
 * - reads what it needs to decide whether the actor must type their password (step-up, rules.ts
 *   `requiresStepUp`), checks it, and hashes any new password, all before the lock;
 * - then runs in withAccessChange: the actor re-read inside the lock, the permission and every rule
 *   checked again on what the database holds now, the change, its clean-up and its audit row in one
 *   transaction. A refused rule rolls back and is recorded; nothing is half done.
 *
 * The caller (src/actions/admin/users.ts) counts the write against the actor's budget first and, after
 * a success, expires the account's session tag and re-renders the page.
 *
 * A password set here exists in memory, as its hash, and in the answer to the browser that asked for
 * a generated one. It is never logged, never in an audit row, never echoed into a form's values.
 */

const ACCOUNT_GONE_MESSAGE = "This account no longer exists. Reload the page.";
const ROLE_GONE_MESSAGE = "This role no longer exists. Reload the page.";
/** The role chosen changed after the dialog decided not to ask for the password: ask again with fresh facts. */
const DECIDED_ON_STALE_FACTS_MESSAGE = "This changed since you opened it. Reload and try again.";
const SAME_ROLE_MESSAGE = "They already hold this role. Choose another one.";
const ALREADY_DISABLED_MESSAGE = "This account is already disabled.";
const ALREADY_ENABLED_MESSAGE = "This account can already sign in.";
const DEVICE_NOUN = { one: "device", other: "devices" } as const;

/** No one yet: the rules see a new account as a customer, below everyone who may create it. */
const NEW_ACCOUNT: TargetAccount = { userId: "", roleId: null, isOwner: false, permissions: [] };

async function readAccount(client: Prisma.TransactionClient | typeof db, userId: string): Promise<AccountAccessRow | null> {
  return client.user.findUnique({ where: { id: userId }, select: ACCOUNT_ACCESS_SELECT });
}

async function readRole(client: Prisma.TransactionClient | typeof db, roleId: string): Promise<RoleSnapshot | null> {
  const row = await client.staffRole.findUnique({ where: { id: roleId }, select: ROLE_ACCESS_SELECT });
  return row ? roleSnapshotOf(row) : null;
}

/** The actor as the lock read them still holds `key` (a demotion a moment ago is judged now). */
function stillHolds(actor: LockedActor, key: Permission): boolean {
  return actor.permissions.includes(key);
}

/** Active Owners other than `userId`: what is left after `userId` stops being one. */
async function otherActiveOwners(tx: Prisma.TransactionClient, userId: string): Promise<number> {
  return tx.staffMember.count({ where: { roleId: OWNER_ROLE_ID, userId: { not: userId }, user: { disabledAt: null } } });
}

/** The step-up check when `write` needs it; null when it passed or was not needed. */
async function stepUp(
  actorId: string,
  write: AccessWrite,
  password: string,
  attempt: AccessAttempt,
): Promise<{ ok: false; error: ActionError } | null> {
  if (!requiresStepUp(write)) return null;
  const verified = await verifyActorPassword(actorId, password, attempt);
  return verified.ok ? null : verified;
}

// ───────────────────────────── Create ─────────────────────────────

export interface CreatedAccount {
  userId: string;
  /** The generated password, to show once; null when it was typed. */
  password: string | null;
}

/** A new account: a customer, or staff with a role (users.create, plus users.assign_role for staff). */
export async function createUser(input: UserCreateInput): Promise<ActionResult<CreatedAccount>> {
  const auth = await authorize("users.create");
  if (!auth.ok) return auth;
  const actorId = auth.data.user.id;
  if (input.roleId !== null) {
    const assign = await authorize("users.assign_role");
    if (!assign.ok) return assign;
  }

  const role = input.roleId === null ? null : await readRole(db, input.roleId);
  if (input.roleId !== null && !role) return fail("NOT_FOUND", ROLE_GONE_MESSAGE, { [USER_FIELDS.roleId]: [ROLE_GONE_MESSAGE] });
  const target: AccessEventTarget = {
    type: "user",
    id: null,
    name: personName(input),
    email: input.email,
  };
  const attempt: AccessAttempt = { attempted: "user.created", target, roleName: role?.name };
  const refused = await stepUp(actorId, { kind: "create_account", isStaff: role !== null }, input.currentPassword, attempt);
  if (refused) return refused;

  const password = input.password ?? generatePassword();
  const passwordHash = await hashPassword(password);
  const passwordMode = input.password === null ? "generate" : "type";

  return withAccessChange<CreatedAccount>(actorId, async (tx, actor): Promise<AccessChangeResult<CreatedAccount>> => {
    if (!stillHolds(actor, "users.create")) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
    let snapshot: RoleSnapshot | null = null;
    if (input.roleId !== null) {
      if (!stillHolds(actor, "users.assign_role")) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
      snapshot = await readRole(tx, input.roleId);
      if (!snapshot) return fail("NOT_FOUND", ROLE_GONE_MESSAGE, { [USER_FIELDS.roleId]: [ROLE_GONE_MESSAGE] });
      const verdict = checkRoleAssignment(actor, NEW_ACCOUNT, snapshot);
      if (!verdict.ok) return refuseChange({ ...attempt, roleName: snapshot.name, reason: verdict.reason });
    }
    // The unique index stays the backstop (a sign-up in the same instant): withAccessChange maps it.
    const taken = await tx.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (taken) {
      const message = "Another account already uses this email.";
      return fail("CONFLICT", message, { [USER_FIELDS.email]: [message] });
    }

    const user = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        marketingOptIn: false,
        lastLoginAt: null,
        // Whoever holds the account must choose their own password: staff before the admin opens.
        passwordChangeRequired: true,
        staffMembership: snapshot ? { create: { roleId: snapshot.id, assignedById: actor.userId } } : undefined,
      },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
    await syncLegacyRole(tx, user.id);
    return ok({
      value: { userId: user.id, password: passwordMode === "generate" ? password : null },
      event: {
        action: "user.created",
        target: userTarget(user),
        details: { roleId: snapshot?.id ?? null, roleName: snapshot?.name ?? null, passwordMode },
      },
    });
  });
}

// ───────────────────────────── Role ─────────────────────────────

export interface RoleChanged {
  name: string;
  to: { id: string; name: string } | null;
  sessionsEnded: number;
}

/**
 * Give, change or remove an account's staff role (users.assign_role). The dialog posts the role it
 * showed as `expectedRoleId`: if another change got there first, this one is refused as stale. The
 * account's sessions end only when it loses keys; a promotion applies on its next request.
 */
export async function changeUserRole(input: UserRoleChangeInput): Promise<ActionResult<RoleChanged>> {
  const auth = await authorize("users.assign_role");
  if (!auth.ok) return auth;
  const actorId = auth.data.user.id;

  const account = await readAccount(db, input.userId);
  if (!account) return fail("NOT_FOUND", ACCOUNT_GONE_MESSAGE);
  const chosen = input.roleId === null ? null : await readRole(db, input.roleId);
  if (input.roleId !== null && !chosen) return fail("NOT_FOUND", ROLE_GONE_MESSAGE, { [USER_FIELDS.roleId]: [ROLE_GONE_MESSAGE] });
  const attempt: AccessAttempt = { attempted: "user.role_changed", target: userTarget(account), roleName: chosen?.name };
  const write: AccessWrite = { kind: "change_role", from: heldRoleOf(account), to: chosen };
  const askedPassword = requiresStepUp(write);
  const refused = await stepUp(actorId, write, input.currentPassword, attempt);
  if (refused) return refused;

  return withAccessChange<RoleChanged>(actorId, async (tx, actor): Promise<AccessChangeResult<RoleChanged>> => {
    if (!stillHolds(actor, "users.assign_role")) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
    const current = await readAccount(tx, input.userId);
    if (!current) return fail("NOT_FOUND", ACCOUNT_GONE_MESSAGE);
    const target = targetAccountOf(current);
    const lockedAttempt: AccessAttempt = { ...attempt, target: userTarget(current) };
    if (target.roleId !== input.expectedRoleId) return refuseChange({ ...lockedAttempt, reason: "stale" });
    if (target.roleId === input.roleId) return fail("VALIDATION", SAME_ROLE_MESSAGE, { [USER_FIELDS.roleId]: [SAME_ROLE_MESSAGE] });

    const role = input.roleId === null ? null : await readRole(tx, input.roleId);
    if (input.roleId !== null && !role) return fail("NOT_FOUND", ROLE_GONE_MESSAGE, { [USER_FIELDS.roleId]: [ROLE_GONE_MESSAGE] });
    const held = heldRoleOf(current);
    // The role may have gained keys since the password question was decided: then it must be asked.
    if (!askedPassword && requiresStepUp({ kind: "change_role", from: held, to: role })) {
      return fail("CONFLICT", DECIDED_ON_STALE_FACTS_MESSAGE);
    }
    const verdict = checkRoleAssignment(actor, target, role);
    if (!verdict.ok) return refuseChange({ ...lockedAttempt, reason: verdict.reason });
    if (target.isOwner && current.disabledAt === null && role?.id !== OWNER_ROLE_ID) {
      const floor = checkOwnerFloor(await otherActiveOwners(tx, current.id));
      if (!floor.ok) return refuseChange({ ...lockedAttempt, reason: floor.reason });
    }

    if (role) {
      await tx.staffMember.upsert({
        where: { userId: current.id },
        create: { userId: current.id, roleId: role.id, assignedById: actor.userId },
        update: { roleId: role.id, assignedAt: new Date(), assignedById: actor.userId },
      });
    } else {
      await tx.staffMember.delete({ where: { userId: current.id } });
    }
    // Losing keys ends the sessions at once; gaining keys applies on the next request (spec 4.5).
    const { losses } = diffAccess(target.permissions, role?.permissions ?? []);
    const { sessionsEnded } = await cleanUpAccess(tx, current.id, {
      sessions: losses.length > 0 || role === null,
      appearanceDraft: losses.includes("appearance.edit"),
    });
    await syncLegacyRole(tx, current.id);
    const to = role ? { id: role.id, name: role.name } : null;
    return ok({
      value: { name: personName(current), to, sessionsEnded },
      event: {
        action: "user.role_changed",
        target: userTarget(current),
        details: { from: held ? { id: held.id, name: held.name } : null, to, sessionsEnded, via: "admin" },
      },
    });
  });
}

// ───────────────────────────── Status ─────────────────────────────

export interface StatusChanged {
  name: string;
  sessionsEnded: number;
}

/**
 * Disable sign-in (users.disable): the sessions, reset links and appearance draft go with it, in the
 * same transaction. Or enable it again: no session or reset link comes back, and any that a write
 * racing the disable stored while it held is ended with the enable. Asking for what already holds is
 * a conflict, so a second click on a stale page tells the actor instead of recording a change.
 */
export async function setUserDisabled(input: UserStatusInput, disabled: boolean): Promise<ActionResult<StatusChanged>> {
  const auth = await authorize("users.disable");
  if (!auth.ok) return auth;
  const actorId = auth.data.user.id;
  const action: UserAccountAction = disabled ? "disable" : "enable";
  const attempted = disabled ? "user.disabled" : "user.enabled";

  const account = await readAccount(db, input.userId);
  if (!account) return fail("NOT_FOUND", ACCOUNT_GONE_MESSAGE);
  const writeFor = (row: AccountAccessRow): AccessWrite =>
    disabled ? { kind: "disable", targetIsOwner: targetAccountOf(row).isOwner } : { kind: "enable" };
  const askedPassword = requiresStepUp(writeFor(account));
  const refused = await stepUp(actorId, writeFor(account), input.currentPassword, { attempted, target: userTarget(account) });
  if (refused) return refused;

  return withAccessChange<StatusChanged>(actorId, async (tx, actor): Promise<AccessChangeResult<StatusChanged>> => {
    if (!stillHolds(actor, "users.disable")) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
    const current = await readAccount(tx, input.userId);
    if (!current) return fail("NOT_FOUND", ACCOUNT_GONE_MESSAGE);
    const target = targetAccountOf(current);
    const lockedAttempt: AccessAttempt = { attempted, target: userTarget(current) };
    const verdict = checkAccountAction(actor, target, action);
    if (!verdict.ok) return refuseChange({ ...lockedAttempt, reason: verdict.reason });
    const isDisabled = current.disabledAt !== null;
    if (disabled && isDisabled) return fail("CONFLICT", ALREADY_DISABLED_MESSAGE);
    if (!disabled && !isDisabled) return fail("CONFLICT", ALREADY_ENABLED_MESSAGE);
    // Made an Owner since the dialog decided not to ask for the password.
    if (!askedPassword && requiresStepUp(writeFor(current))) return fail("CONFLICT", DECIDED_ON_STALE_FACTS_MESSAGE);

    if (!disabled) {
      await tx.user.update({ where: { id: current.id }, data: { disabledAt: null } });
      // A disabled account's sessions and links are refused, not gone: one stored by a sign-in or a
      // reset request that was under way when the account was disabled would work again from here.
      const { sessionsEnded } = await cleanUpAccess(tx, current.id, { sessions: true, resetTokens: true });
      await syncLegacyRole(tx, current.id);
      return ok({
        value: { name: personName(current), sessionsEnded },
        event: { action: "user.enabled", target: userTarget(current), details: {} },
      });
    }

    if (target.isOwner) {
      const floor = checkOwnerFloor(await otherActiveOwners(tx, current.id));
      if (!floor.ok) return refuseChange({ ...lockedAttempt, reason: floor.reason });
    }
    await tx.user.update({ where: { id: current.id }, data: { disabledAt: new Date() } });
    const { sessionsEnded } = await cleanUpAccess(tx, current.id, END_ALL_ACCESS);
    await syncLegacyRole(tx, current.id);
    return ok({
      value: { name: personName(current), sessionsEnded },
      event: { action: "user.disabled", target: userTarget(current), details: { sessionsEnded } },
    });
  });
}

// ───────────────────────────── Password ─────────────────────────────

export interface PasswordReset {
  name: string;
  /** The generated password, to show once; null when it was typed. */
  password: string | null;
}

/**
 * Set a new password for an account (users.reset_password, always with step-up). The holder must
 * choose their own at the next sign-in; their sessions and reset links end now.
 */
export async function resetUserPassword(input: UserPasswordResetInput): Promise<ActionResult<PasswordReset>> {
  const auth = await authorize("users.reset_password");
  if (!auth.ok) return auth;
  const actorId = auth.data.user.id;

  const account = await readAccount(db, input.userId);
  if (!account) return fail("NOT_FOUND", ACCOUNT_GONE_MESSAGE);
  const attempt: AccessAttempt = { attempted: "user.password_reset", target: userTarget(account) };
  const refused = await stepUp(actorId, { kind: "reset_password" }, input.currentPassword, attempt);
  if (refused) return refused;

  const password = input.password ?? generatePassword();
  const passwordHash = await hashPassword(password);
  const mode = input.password === null ? "generate" : "type";

  return withAccessChange<PasswordReset>(actorId, async (tx, actor): Promise<AccessChangeResult<PasswordReset>> => {
    if (!stillHolds(actor, "users.reset_password")) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
    const current = await readAccount(tx, input.userId);
    if (!current) return fail("NOT_FOUND", ACCOUNT_GONE_MESSAGE);
    const verdict = checkAccountAction(actor, targetAccountOf(current), "reset_password");
    if (!verdict.ok) return refuseChange({ ...attempt, target: userTarget(current), reason: verdict.reason });

    await tx.user.update({ where: { id: current.id }, data: { passwordHash, passwordChangeRequired: true } });
    await cleanUpAccess(tx, current.id, { sessions: true, resetTokens: true });
    return ok({
      value: { name: personName(current), password: mode === "generate" ? password : null },
      event: { action: "user.password_reset", target: userTarget(current), details: { mode, via: "admin" } },
    });
  });
}

// ───────────────────────────── Sign out ─────────────────────────────

export interface SignedOutAccount {
  signedOut: number;
}

/** End every session of an account (users.sign_out). No step-up: it takes access away and grants nothing. */
export async function signOutUserEverywhere(userId: string): Promise<ActionResult<SignedOutAccount>> {
  const auth = await authorize("users.sign_out");
  if (!auth.ok) return auth;

  type SignedOut = SignedOutAccount & { name: string };
  const result = await withAccessChange<SignedOut>(auth.data.user.id, async (tx, actor): Promise<AccessChangeResult<SignedOut>> => {
    if (!stillHolds(actor, "users.sign_out")) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
    const current = await readAccount(tx, userId);
    if (!current) return fail("NOT_FOUND", ACCOUNT_GONE_MESSAGE);
    const verdict = checkAccountAction(actor, targetAccountOf(current), "sign_out");
    if (!verdict.ok) {
      return refuseChange({ attempted: "user.signed_out", target: userTarget(current), reason: verdict.reason });
    }
    // Expired rows go too, but only live sessions were devices still signed in.
    const signedOut = await tx.session.count({ where: { userId, expiresAt: { gt: new Date() } } });
    await endSessions(tx, userId);
    return ok({
      value: { signedOut, name: personName(current) },
      event: { action: "user.signed_out", target: userTarget(current), details: { sessionsEnded: signedOut, via: "users" } },
    });
  });
  if (!result.ok) return result;
  const { signedOut, name } = result.data;
  const message =
    signedOut === 0 ? `${name} was not signed in anywhere.` : `${name} is signed out of ${formatCountNoun(signedOut, DEVICE_NOUN)}.`;
  return ok({ signedOut }, message);
}

// ───────────────────────────── Delete ─────────────────────────────

export interface DeletedAccount {
  name: string;
  orders: number;
  reviews: number;
}

/**
 * Delete a customer account (users.delete, step-up, the email typed to confirm). Staff accounts are
 * refused: remove the role first, under the role rules. Orders and reviews stay, unlinked; the
 * sessions, addresses, cart, wishlist and reset links go with the account; the appearance draft,
 * which has no foreign key, is deleted first.
 */
export async function deleteUser(input: UserDeleteInput): Promise<ActionResult<DeletedAccount>> {
  const auth = await authorize("users.delete");
  if (!auth.ok) return auth;
  const actorId = auth.data.user.id;

  const account = await readAccount(db, input.userId);
  if (!account) return fail("NOT_FOUND", ACCOUNT_GONE_MESSAGE);
  if (input.confirmEmail.trim().toLowerCase() !== account.email.toLowerCase()) {
    return fail("VALIDATION", CONFIRM_EMAIL_MESSAGE, { [USER_FIELDS.confirmEmail]: [CONFIRM_EMAIL_MESSAGE] });
  }
  const attempt: AccessAttempt = { attempted: "user.deleted", target: userTarget(account) };
  const refused = await stepUp(actorId, { kind: "delete_account" }, input.currentPassword, attempt);
  if (refused) return refused;

  return withAccessChange<DeletedAccount>(actorId, async (tx, actor): Promise<AccessChangeResult<DeletedAccount>> => {
    if (!stillHolds(actor, "users.delete")) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
    const current = await readAccount(tx, input.userId);
    if (!current) return fail("NOT_FOUND", ACCOUNT_GONE_MESSAGE);
    const verdict = checkAccountAction(actor, targetAccountOf(current), "delete");
    if (!verdict.ok) return refuseChange({ ...attempt, target: userTarget(current), reason: verdict.reason });

    // One statement after another: the transaction has one connection.
    const orders = await tx.order.count({ where: { userId: current.id } });
    const reviews = await tx.review.count({ where: { userId: current.id } });
    await deleteAppearanceDraftOf(tx, current.id);
    await tx.user.delete({ where: { id: current.id } });
    return ok({
      value: { name: personName(current), orders, reviews },
      event: { action: "user.deleted", target: userTarget(current), details: { orders, reviews } },
    });
  });
}
