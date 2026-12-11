import "server-only";

import {
  parseAccessEvent,
  type AccessEventAction,
  type AccessEventDetails,
  type AccessTargetType,
  type DenyReason,
} from "@/domain/access";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";
import { UNKNOWN_CLIENT_IP } from "@/lib/rate-limit/client-ip";
import type { StaffSession } from "@/types/access";

/**
 * Writing the access audit trail (src/domain/access/events.ts says what each row holds). Rows are
 * snapshots: names, emails and role names as they were at the time, so a later rename or deletion
 * does not rewrite history, and no foreign key ties a row to what it describes.
 *
 * Done changes are written by withAccessChange (./lock.ts) in the transaction of the change itself.
 * Refusals are written here, on their own and best-effort: the refusal is the answer the caller needs,
 * and a failed log write must not turn it into an error. Exports are written before the file is sent,
 * and a failed write stops the export: no personal data leaves without a record.
 */

/** Who acted, as the row will remember them. */
export interface AccessActorSnapshot {
  userId: string;
  name: string;
  email: string;
  /** The role held at the time, or null when the account no longer holds one. */
  roleName: string | null;
}

/** What a row is about: an account, a role, or an export. */
export interface AccessEventTarget {
  type: AccessTargetType;
  id: string | null;
  name: string;
  email: string | null;
}

/** Actions the app writes: the erasure procedure's row is written by hand, never through here. */
type WrittenAction = Exclude<AccessEventAction, "audit.erased">;

/** One row to write: the action, what it is about, and its typed details. */
export type AccessEventInput = {
  [TAction in WrittenAction]: { action: TAction; target: AccessEventTarget; details: AccessEventDetails<TAction> };
}[WrittenAction];

/** What a refused attempt tried, so the log can say "Refused: tried to assign Admin to Lan Tran". */
export interface AccessAttempt {
  attempted: AccessEventAction;
  target: AccessEventTarget;
  /** The role being assigned or created, when there is one. */
  roleName?: string;
}

export interface AccessRefusal extends AccessAttempt {
  reason: DenyReason;
}

const EXPORT_TARGET_NAMES: Readonly<Record<AccessEventDetails<"data.exported">["kind"], string>> = {
  newsletter: "Newsletter subscribers",
};

function personName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`.trim();
}

export function userTarget(user: { id: string; firstName: string; lastName: string; email: string }): AccessEventTarget {
  return { type: "user", id: user.id, name: personName(user), email: user.email };
}

export function roleTarget(role: { id: string | null; name: string }): AccessEventTarget {
  return { type: "role", id: role.id, name: role.name, email: null };
}

/** The signed-in staff member as an audit actor, from the live session read. */
export function staffActor(staff: StaffSession): AccessActorSnapshot {
  return { userId: staff.user.id, name: personName(staff.user), email: staff.user.email, roleName: staff.access.roleName };
}

/**
 * The caller's address as the rate limits see it (./client-ip.ts: the trusted proxy's view, IPv6 cut
 * to its /64), or null when the request carried none worth keeping.
 */
export async function clientAddressForAudit(): Promise<string | null> {
  const address = await getClientIp();
  return address === UNKNOWN_CLIENT_IP ? null : address;
}

/**
 * The row for `event`. The details are checked against the action's schema, which also drops any
 * field it does not name: whatever a caller spread into them by mistake (a password, a hash) never
 * reaches the table. A mismatch is a bug in the caller and throws, which rolls the change back.
 */
export function toAccessEventRow(
  event: AccessEventInput,
  actor: AccessActorSnapshot,
  ipAddress: string | null,
): Prisma.AccessEventCreateInput {
  const record = parseAccessEvent(event.action, event.details);
  if (!record) throw new Error(`The details of a ${event.action} audit event do not fit its schema.`);
  return {
    action: record.action,
    outcome: record.action === "access.refused" ? "refused" : "done",
    actorId: actor.userId,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.roleName,
    targetType: event.target.type,
    targetId: event.target.id,
    targetName: event.target.name,
    targetEmail: event.target.email,
    details: record.details as Prisma.InputJsonObject,
    ipAddress,
  };
}

/** The account as an audit actor, read now; null when it no longer exists. */
export async function readActorSnapshot(userId: string): Promise<AccessActorSnapshot | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { firstName: true, lastName: true, email: true, staffMembership: { select: { staffRole: { select: { name: true } } } } },
  });
  if (!user) return null;
  return { userId, name: personName(user), email: user.email, roleName: user.staffMembership?.staffRole.name ?? null };
}

function refusalEvent(refusal: AccessRefusal): AccessEventInput {
  const details: AccessEventDetails<"access.refused"> = { attempted: refusal.attempted, reason: refusal.reason };
  if (refusal.roleName !== undefined) details.roleName = refusal.roleName;
  return { action: "access.refused", target: refusal.target, details };
}

/**
 * Record a refused access write or a wrong step-up password, outside any transaction (the refused
 * change itself was rolled back). Best-effort: a failure is logged, never thrown. Pass the actor as
 * read inside the lock when there is one, so the row shows the role that was refused.
 */
export async function recordRefusal(actor: AccessActorSnapshot | string, refusal: AccessRefusal): Promise<void> {
  const actorId = typeof actor === "string" ? actor : actor.userId;
  try {
    const snapshot = typeof actor === "string" ? await readActorSnapshot(actor) : actor;
    // An account deleted meanwhile has nobody left to attribute the attempt to.
    if (!snapshot) return;
    await db.accessEvent.create({ data: toAccessEventRow(refusalEvent(refusal), snapshot, await clientAddressForAudit()) });
  } catch (error) {
    console.error("[access] A refused access change could not be recorded.", {
      actorId,
      attempted: refusal.attempted,
      reason: refusal.reason,
      error,
    });
  }
}

/**
 * Record a bulk export of personal data before it is sent. Throws when the row cannot be written, so
 * the caller answers with an error instead of the file.
 */
export async function recordExport(actor: AccessActorSnapshot, details: AccessEventDetails<"data.exported">): Promise<void> {
  const target: AccessEventTarget = { type: "export", id: null, name: EXPORT_TARGET_NAMES[details.kind], email: null };
  const event: AccessEventInput = { action: "data.exported", target, details };
  await db.accessEvent.create({ data: toAccessEventRow(event, actor, await clientAddressForAudit()) });
}
