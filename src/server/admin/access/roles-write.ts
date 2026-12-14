import "server-only";

import {
  STALE_ROLE_MESSAGE,
  addedPermissions,
  checkRoleDelete,
  checkRoleSave,
  effectivePermissions,
  requiresStepUp,
  roleNameKey,
  type Permission,
  type RoleSnapshot,
} from "@/domain/access";
import type { Prisma } from "@/generated/prisma/client";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_FIELDS, type RoleDeleteInput, type RoleSheetInput } from "@/lib/validation/admin/roles";
import { fail, ok, type ActionResult } from "@/types/action";

import { actorAccessOf } from "./accounts";
import { roleTarget, type AccessAttempt } from "./audit";
import { NOT_ALLOWED_MESSAGE, ROLE_NAME_TAKEN_MESSAGE, refuseChange, withAccessChange, type AccessChangeResult, type LockedActor } from "./lock";
import { verifyActorPassword } from "./reauth";

/**
 * The roles area's writes (spec 5.7, 6): create a role (blank or a duplicate), save one, delete one.
 * Each one:
 * - checks roles.manage (`authorize`, again: the action did too, and a service is an endpoint of its own);
 * - for a save that adds keys, asks for the actor's password before the lock (step-up, rules.ts
 *   `requiresStepUp`), and refuses inside the lock a save that adds keys to the role as held there
 *   without having asked: a stolen session must not widen what a role's members can do;
 * - then runs in withAccessChange: the actor re-read inside the lock, the key and every rule checked
 *   again on what the database holds now (the Owner role is fixed, nobody touches the role they hold,
 *   and a non-Owner keeps every role they create or edit strictly below their own access, before and
 *   after), the stored version compared, the write and its audit row in one transaction.
 *
 * Members keep their sessions when their role changes: their next request reads the new set. The
 * caller (src/actions/admin/roles.ts) counts the write against the actor's budget first and, after a
 * success, expires the role's tag so its members' cached access goes too.
 */

const ROLE_GONE_MESSAGE = "This role no longer exists. Reload the page.";
export const ROLE_UNCHANGED_MESSAGE = "Nothing changed: the role is as stored.";

const ROLE_WRITE_SELECT = {
  id: true,
  name: true,
  description: true,
  permissions: true,
  version: true,
} satisfies Prisma.StaffRoleSelect;

type RoleWriteRow = Prisma.StaffRoleGetPayload<{ select: typeof ROLE_WRITE_SELECT }>;

async function readRole(client: Prisma.TransactionClient | typeof db, roleId: string): Promise<RoleWriteRow | null> {
  return client.staffRole.findUnique({ where: { id: roleId }, select: ROLE_WRITE_SELECT });
}

function snapshotOf(row: RoleWriteRow): RoleSnapshot {
  return { id: row.id, name: row.name, permissions: effectivePermissions(row.id, row.permissions) };
}

/** The actor as the lock read them still holds roles.manage (a demotion a moment ago is judged now). */
function stillManages(actor: LockedActor): boolean {
  return actor.permissions.includes("roles.manage");
}

/** Another role already answers to this name (`nameKey`): the unique index stays the backstop. */
async function nameTaken(tx: Prisma.TransactionClient, name: string, exceptRoleId: string | null): Promise<boolean> {
  const holder = await tx.staffRole.findUnique({ where: { nameKey: roleNameKey(name) }, select: { id: true } });
  return holder !== null && holder.id !== exceptRoleId;
}

function nameTakenFailure() {
  return fail("CONFLICT", ROLE_NAME_TAKEN_MESSAGE, { [ROLE_FIELDS.name]: [ROLE_NAME_TAKEN_MESSAGE] });
}

function sameKeys(a: readonly Permission[], b: readonly Permission[]): boolean {
  return a.length === b.length && a.every((key, index) => key === b[index]);
}

// ───────────────────────────── Create ─────────────────────────────

export interface CreatedRole {
  roleId: string;
  name: string;
}

/**
 * A new role (roles.manage), blank or a duplicate of `fromRoleId`. It grants nobody until assigned,
 * so it needs no password; it must still sit strictly below the actor's access, unless they are an
 * Owner. The audit row records the role it copied, if that role still exists.
 */
export async function createStaffRole(input: RoleSheetInput): Promise<ActionResult<CreatedRole>> {
  const auth = await authorize("roles.manage");
  if (!auth.ok) return auth;
  const attempt: AccessAttempt = {
    attempted: "role.created",
    target: roleTarget({ id: null, name: input.name }),
    roleName: input.name,
  };

  return withAccessChange<CreatedRole>(auth.data.user.id, async (tx, actor): Promise<AccessChangeResult<CreatedRole>> => {
    if (!stillManages(actor)) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
    const verdict = checkRoleSave(actor, null, input.permissions);
    if (!verdict.ok) return refuseChange({ ...attempt, reason: verdict.reason });
    if (await nameTaken(tx, input.name, null)) return nameTakenFailure();
    const source = input.fromRoleId
      ? await tx.staffRole.findUnique({ where: { id: input.fromRoleId }, select: { id: true } })
      : null;

    const role = await tx.staffRole.create({
      data: {
        name: input.name,
        nameKey: roleNameKey(input.name),
        description: input.description,
        permissions: input.permissions,
      },
      select: { id: true, name: true },
    });
    return ok({
      value: { roleId: role.id, name: role.name },
      event: {
        action: "role.created",
        target: roleTarget(role),
        details: { permissions: input.permissions, fromRoleId: source?.id ?? null },
      },
    });
  });
}

// ───────────────────────────── Save ─────────────────────────────

export interface SavedRole {
  roleId: string;
  name: string;
  /** The stored version after the save. */
  version: number;
  /** Accounts holding the role: their next request reads the new set. */
  members: number;
  added: Permission[];
  removed: Permission[];
  /** False when the form held what was stored: nothing was written or recorded. */
  changed: boolean;
}

/**
 * Save a role's name, description and keys (roles.manage). The form posts the version it opened
 * with: if anyone saved in between, this save is refused as stale. Adding keys asks for the actor's
 * password; removing them does not. A form that changes nothing writes and records nothing.
 */
export async function updateStaffRole(roleId: string, input: RoleSheetInput): Promise<ActionResult<SavedRole>> {
  const auth = await authorize("roles.manage");
  if (!auth.ok) return auth;
  const actorId = auth.data.user.id;

  const stored = await readRole(db, roleId);
  if (!stored) return fail("NOT_FOUND", ROLE_GONE_MESSAGE);
  const before = snapshotOf(stored);
  const attempt: AccessAttempt = { attempted: "role.updated", target: roleTarget(stored) };
  const isUnchanged =
    stored.version === input.version &&
    stored.name === input.name &&
    stored.description === input.description &&
    sameKeys(before.permissions, input.permissions);
  // Nothing to write; the rules still decide whether the actor may touch the role at all.
  if (isUnchanged && checkRoleSave(actorAccessOf(auth.data), before, input.permissions).ok) {
    const members = await db.staffMember.count({ where: { roleId } });
    return ok(
      { roleId, name: stored.name, version: stored.version, members, added: [], removed: [], changed: false },
      ROLE_UNCHANGED_MESSAGE,
    );
  }
  // No form ever showed a version the role has not reached: a save landing before the lock could make
  // it current, and the password question below would have been skipped for it.
  if (input.version > stored.version) return fail("CONFLICT", STALE_ROLE_MESSAGE);
  // A form opened on an older version is refused as stale inside the lock: no password to ask for it.
  const askedPassword =
    stored.version === input.version && requiresStepUp({ kind: "save_role", before: before.permissions, after: input.permissions });
  if (askedPassword) {
    const verified = await verifyActorPassword(actorId, input.currentPassword, attempt);
    if (!verified.ok) return verified;
  }

  return withAccessChange<SavedRole>(actorId, async (tx, actor): Promise<AccessChangeResult<SavedRole>> => {
    if (!stillManages(actor)) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
    const current = await readRole(tx, roleId);
    if (!current) return fail("NOT_FOUND", ROLE_GONE_MESSAGE);
    const snapshot = snapshotOf(current);
    const lockedAttempt: AccessAttempt = { ...attempt, target: roleTarget(current) };
    const verdict = checkRoleSave(actor, snapshot, input.permissions);
    if (!verdict.ok) return refuseChange({ ...lockedAttempt, reason: verdict.reason });
    if (current.version !== input.version) return refuseChange({ ...lockedAttempt, reason: "stale" }, STALE_ROLE_MESSAGE);
    // The password question was decided on the keys read before the lock; the save adds to the keys
    // held now. Whenever those make it widen the role, the question must have been asked (as
    // changeUserRole checks for a role that gained keys meanwhile).
    if (!askedPassword && requiresStepUp({ kind: "save_role", before: snapshot.permissions, after: input.permissions })) {
      return fail("CONFLICT", STALE_ROLE_MESSAGE);
    }
    if (await nameTaken(tx, input.name, current.id)) return nameTakenFailure();

    const { count } = await tx.staffRole.updateMany({
      where: { id: current.id, version: input.version },
      data: {
        name: input.name,
        nameKey: roleNameKey(input.name),
        description: input.description,
        permissions: input.permissions,
        version: { increment: 1 },
      },
    });
    if (count === 0) return refuseChange({ ...lockedAttempt, reason: "stale" }, STALE_ROLE_MESSAGE);

    const members = await tx.staffMember.count({ where: { roleId: current.id } });
    const added = addedPermissions(snapshot.permissions, input.permissions);
    const removed = addedPermissions(input.permissions, snapshot.permissions);
    const version = current.version + 1;
    const isRenamed = current.name !== input.name;
    return ok({
      value: { roleId: current.id, name: input.name, version, members, added, removed, changed: true },
      event: {
        action: "role.updated",
        target: roleTarget({ id: current.id, name: input.name }),
        details: {
          ...(isRenamed ? { name: { from: current.name, to: input.name } } : {}),
          descriptionChanged: current.description !== input.description,
          added,
          removed,
          version,
          members,
        },
      },
    });
  });
}

// ───────────────────────────── Delete ─────────────────────────────

export interface DeletedRole {
  roleId: string;
  name: string;
}

/**
 * Delete a role (roles.manage): only one without members, never the Owner role, the actor's own, or
 * one not strictly below them, and only the version the sheet showed. The foreign key from memberships
 * stays the backstop: a member added in the same instant makes the delete fail as "still in use".
 */
export async function deleteStaffRole(input: RoleDeleteInput): Promise<ActionResult<DeletedRole>> {
  const auth = await authorize("roles.manage");
  if (!auth.ok) return auth;

  return withAccessChange<DeletedRole>(auth.data.user.id, async (tx, actor): Promise<AccessChangeResult<DeletedRole>> => {
    if (!stillManages(actor)) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
    const current = await readRole(tx, input.roleId);
    if (!current) return fail("NOT_FOUND", ROLE_GONE_MESSAGE);
    const snapshot = snapshotOf(current);
    const attempt: AccessAttempt = { attempted: "role.deleted", target: roleTarget(current) };
    const members = await tx.staffMember.count({ where: { roleId: current.id } });
    const verdict = checkRoleDelete(actor, snapshot, members);
    if (!verdict.ok) return refuseChange({ ...attempt, reason: verdict.reason });
    if (current.version !== input.version) return refuseChange({ ...attempt, reason: "stale" }, STALE_ROLE_MESSAGE);

    await tx.staffRole.delete({ where: { id: current.id } });
    return ok({
      value: { roleId: current.id, name: current.name },
      event: { action: "role.deleted", target: roleTarget(current), details: { permissions: [...snapshot.permissions] } },
    });
  });
}
