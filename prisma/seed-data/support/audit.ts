/**
 * Access audit rows written by the seed and the db:* staff scripts, in the shape the app's writer
 * (src/server/admin/access/audit.ts, which is "server-only" and cannot be imported here) gives them.
 * The actor is the script, not a person: no actor id, email, role or address. That is also what the
 * seed's guard counts on: a row with an actor id means someone acted through the admin.
 */
import { parseAccessEvent, type AccessEventAction, type AccessEventDetails } from "@/domain/access/events";
import type { Prisma } from "@/generated/prisma/client";

/** The actor of the rows `npm run db:seed` writes. */
export const SEED_ACTOR_NAME = "Seed script";
/** The actor of the rows `npm run db:seed:staff` and `npm run db:grant-owner` write. */
export const COMMAND_LINE_ACTOR_NAME = "Command line";

/** The actions a script records. */
type ScriptAction = Extract<AccessEventAction, "seed.staff_seeded" | "user.role_changed" | "user.enabled" | "user.password_reset" | "role.created">;

export type ScriptAccessEvent = {
  [TAction in ScriptAction]: { action: TAction; details: AccessEventDetails<TAction> };
}[ScriptAction];

/** An account or a role, as the row remembers it at the time. */
export type ScriptEventTarget =
  | { type: "user"; id: string; firstName: string; lastName: string; email: string }
  | { type: "role"; id: string; name: string };

function targetColumns(target: ScriptEventTarget) {
  if (target.type === "role") return { targetType: target.type, targetId: target.id, targetName: target.name, targetEmail: null };
  const name = `${target.firstName} ${target.lastName}`.trim();
  return { targetType: target.type, targetId: target.id, targetName: name, targetEmail: target.email };
}

/**
 * The row for `event`. As in the app, the details are checked against the action's schema, which drops
 * any field it does not name, so nothing a caller spread into them by mistake reaches the table. The id
 * is left to the database default: audit rows outlive reseeds, so a fixed id would collide.
 */
export function scriptAccessEventRow(
  event: ScriptAccessEvent,
  actorName: string,
  target: ScriptEventTarget,
  createdAt: Date,
): Prisma.AccessEventCreateManyInput {
  const record = parseAccessEvent(event.action, event.details);
  if (!record) throw new Error(`The details of a ${event.action} audit event do not fit its schema.`);
  return {
    createdAt,
    action: record.action,
    outcome: "done",
    actorId: null,
    actorName,
    actorEmail: null,
    actorRole: null,
    ...targetColumns(target),
    details: record.details as Prisma.InputJsonObject,
    ipAddress: null,
  };
}
