import "server-only";

import {
  CHANGE_PASSWORD_FIRST_MESSAGE,
  DENY_MESSAGES,
  OWNER_ROLE_ID,
  effectivePermissions,
  type ActorAccess,
  type DenyReason,
} from "@/domain/access";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { lockRowsForUpdate } from "@/server/db/dialect";
import { fail, ok, type ActionError, type ActionErrorCode, type ActionResult } from "@/types/action";

import {
  clientAddressForAudit,
  recordRefusal,
  toAccessEventRow,
  type AccessEventInput,
  type AccessRefusal,
} from "./audit";

/**
 * The one way an access write runs (spec 6.3). Every change to accounts' roles, status or passwords
 * and to roles goes through withAccessChange, which:
 * - serializes it with every other access write, by locking the Owner role's row: on PostgreSQL the
 *   second writer waits, and its reads then see the first one's commit; SQLite writes one at a time;
 * - re-reads the actor inside that lock, so an actor demoted, disabled or forced to change their
 *   password a moment ago is judged by what holds now, not by the check their request passed;
 * - lets `apply` check every rule before its first write, and rolls back whatever it wrote when it
 *   refuses anyway, so a refusal never leaves half a change;
 * - writes the audit row in the same transaction, so no change commits without its record, and a
 *   failed record rolls the change back.
 *
 * What may take long (authorize, parsing, rate limits, the step-up password check, bcrypt hashing of a
 * new password) happens before, in the action, so the lock is held for milliseconds.
 */

/** A done change: what the caller gets back, and the audit row that records it. */
export interface AccessChange<T> {
  value: T;
  event: Exclude<AccessEventInput, { action: "access.refused" }>;
}

/** A change a rule refused: the caller's answer, and what the audit trail records about the attempt. */
export interface AccessRefused {
  ok: false;
  error: ActionError;
  refusal: AccessRefusal;
}

/** A plain failure (`fail(...)`, nothing worth recording), a refusal, or the change. */
export type AccessChangeResult<T> = ActionResult<AccessChange<T>> | AccessRefused;

/** The actor as read inside the lock: rank facts for src/domain/access/rules.ts, snapshots for the row. */
export interface LockedActor extends ActorAccess {
  name: string;
  email: string;
  roleName: string;
}

export const NOT_ALLOWED_MESSAGE = "Your account can no longer make this change. Reload to see your access.";
export const ACCESS_EMAIL_TAKEN_MESSAGE = "Another account already uses this email.";
export const ROLE_NAME_TAKEN_MESSAGE = "Another role already has this name.";
export const ACCESS_TARGET_GONE_MESSAGE = "This account or role no longer exists. Reload and try again.";
export const ACCESS_RETRY_MESSAGE = "Another change got in the way, and nothing was saved. Try again.";

/** Writers queue for SQLite's single write lock; the lock itself is held for milliseconds. */
const ACCESS_TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

/** Refusals about the state of things rather than the actor's rank. */
const DENY_CODES: Readonly<Partial<Record<DenyReason, ActionErrorCode>>> = {
  stale: "CONFLICT",
  last_owner: "CONFLICT",
  role_in_use: "CONFLICT",
  wrong_password: "VALIDATION",
};

/** A rule's refusal, worded by DENY_MESSAGES unless the write has its own words (a stale role save). */
export function refuseChange(refusal: AccessRefusal, message: string = DENY_MESSAGES[refusal.reason]): AccessRefused {
  return { ...fail(DENY_CODES[refusal.reason] ?? "FORBIDDEN", message), refusal };
}

/** Raised inside the transaction to roll it back; carries the answer out of it. */
class RolledBack extends Error {
  constructor(
    readonly result: { ok: false; error: ActionError },
    readonly refusal: AccessRefusal | null,
    readonly actor: LockedActor | null,
  ) {
    super("The access change was rolled back.");
  }
}

/**
 * Take the access-write lock and check that the Owner role is there. Without it nobody could tell
 * Owners apart, so every access write fails closed (a thrown error, not a refusal) until it is back.
 */
export async function lockAccessWrites(tx: Prisma.TransactionClient): Promise<void> {
  await lockRowsForUpdate(tx, "StaffRole", [OWNER_ROLE_ID]);
  const ownerRole = await tx.staffRole.findUnique({ where: { id: OWNER_ROLE_ID }, select: { id: true } });
  if (!ownerRole) throw new Error("The Owner role is missing: access changes are refused until it is restored.");
}

/**
 * The actor as the database has it now: a staff member, enabled, with a password of their own. The
 * same conditions authorize checked before the lock, re-read because they may have changed since.
 */
export async function readLockedActor(tx: Prisma.TransactionClient, actorId: string): Promise<ActionResult<LockedActor>> {
  const user = await tx.user.findUnique({
    where: { id: actorId },
    select: {
      firstName: true,
      lastName: true,
      email: true,
      disabledAt: true,
      passwordChangeRequired: true,
      staffMembership: { select: { roleId: true, staffRole: { select: { name: true, permissions: true } } } },
    },
  });
  const membership = user?.staffMembership;
  if (!user || !membership || user.disabledAt !== null) return fail("FORBIDDEN", NOT_ALLOWED_MESSAGE);
  if (user.passwordChangeRequired) return fail("FORBIDDEN", CHANGE_PASSWORD_FIRST_MESSAGE);
  return ok({
    userId: actorId,
    roleId: membership.roleId,
    isOwner: membership.roleId === OWNER_ROLE_ID,
    permissions: effectivePermissions(membership.roleId, membership.staffRole.permissions),
    name: `${user.firstName} ${user.lastName}`.trim(),
    email: user.email,
    roleName: membership.staffRole.name,
  });
}

const UNIQUE_CONSTRAINT_VIOLATION = "P2002";
const FOREIGN_KEY_VIOLATION = "P2003";
const RECORD_NOT_FOUND = "P2025";
/** PostgreSQL's deadlock (40P01) or serialization failure (40001), as the pg adapter reports both. */
const WRITE_CONFLICT = "P2034";

/**
 * Which model a unique refusal came from: the client names it in `modelName`, and the driver adapter
 * the table. Never the message, which quotes the calling source code. Each of the two models has one
 * unique column an access write can collide on (User.email, StaffRole.nameKey).
 */
function uniqueViolationModel(error: Prisma.PrismaClientKnownRequestError): "User" | "StaffRole" | null {
  const meta = error.meta ?? {};
  const model = meta.modelName ?? meta.table;
  return model === "User" || model === "StaffRole" ? model : null;
}

/**
 * Database refusals a check inside the lock cannot rule out, as answers: a customer signing up with
 * the email being given to a new account, a role deleted while a write pointed at it, a row gone, and
 * a transaction PostgreSQL ended because it waited in a circle with a write outside the lock (an
 * account write of its holder): that one rolled back whole, so trying again is safe. Anything else is
 * unexpected and stays thrown.
 */
export function mapAccessWriteError(error: unknown): { ok: false; error: ActionError } | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return null;
  switch (error.code) {
    case UNIQUE_CONSTRAINT_VIOLATION: {
      const model = uniqueViolationModel(error);
      if (model === "User") return fail("CONFLICT", ACCESS_EMAIL_TAKEN_MESSAGE, { email: [ACCESS_EMAIL_TAKEN_MESSAGE] });
      if (model === "StaffRole") return fail("CONFLICT", ROLE_NAME_TAKEN_MESSAGE, { name: [ROLE_NAME_TAKEN_MESSAGE] });
      return null;
    }
    case FOREIGN_KEY_VIOLATION:
      return fail("CONFLICT", DENY_MESSAGES.role_in_use);
    case RECORD_NOT_FOUND:
      return fail("NOT_FOUND", ACCESS_TARGET_GONE_MESSAGE);
    case WRITE_CONFLICT:
      return fail("CONFLICT", ACCESS_RETRY_MESSAGE);
    default:
      return null;
  }
}

/**
 * Run one access write: lock, re-read the actor, `apply`, record. `apply` must make every check before
 * its first write and return a refusal (refuseChange) or a plain failure instead of throwing; both roll
 * back anything it wrote. A refusal is then recorded on its own, best-effort; a plain failure is not.
 */
export async function withAccessChange<T>(
  actorId: string,
  apply: (tx: Prisma.TransactionClient, actor: LockedActor) => Promise<AccessChangeResult<T>>,
): Promise<ActionResult<T>> {
  // Read before the lock: it is the request's, and the lock should wait on nothing but the database.
  const ipAddress = await clientAddressForAudit();
  try {
    return await db.$transaction(async (tx) => {
      await lockAccessWrites(tx);
      const actor = await readLockedActor(tx, actorId);
      if (!actor.ok) throw new RolledBack(actor, null, null);
      const change = await apply(tx, actor.data);
      if (!change.ok) {
        const refusal = "refusal" in change ? change.refusal : null;
        throw new RolledBack(fail(change.error.code, change.error.message, change.error.fieldErrors), refusal, actor.data);
      }
      await tx.accessEvent.create({ data: toAccessEventRow(change.data.event, actor.data, ipAddress) });
      return ok(change.data.value);
    }, ACCESS_TRANSACTION_OPTIONS);
  } catch (error) {
    if (error instanceof RolledBack) {
      if (error.refusal) await recordRefusal(error.actor ?? actorId, error.refusal);
      return error.result;
    }
    const mapped = mapAccessWriteError(error);
    if (mapped) return mapped;
    throw error;
  }
}
