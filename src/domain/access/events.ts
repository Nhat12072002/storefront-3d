/**
 * The access audit trail: what each recorded action stores in `AccessEvent.details`, and how a row
 * reads in the audit log. Details never hold a person's name or email (the snapshot columns do, so
 * erasure has one place to reach) and never a password, hash or token.
 *
 * Rows are append-only and outlive code changes, so reading is lenient where writing is strict:
 * unknown fields are ignored, permission keys stay as recorded (a key removed from the catalogue
 * since is still shown), and a row whose details no longer parse still gets a plain description.
 */
import { z } from "zod";

import { DENY_REASONS, type DenyReason } from "./rules";

export const ACCESS_EVENT_ACTIONS = [
  "user.created",
  "user.role_changed",
  "user.disabled",
  "user.enabled",
  "user.password_reset",
  "user.signed_out",
  "user.deleted",
  "role.created",
  "role.updated",
  "role.deleted",
  "account.password_changed",
  "data.exported",
  "access.refused",
  "seed.staff_seeded",
  // Written by hand by the erasure procedure in docs/DATABASES.md, never by the app.
  "audit.erased",
] as const;
export type AccessEventAction = (typeof ACCESS_EVENT_ACTIONS)[number];

export const ACCESS_EVENT_OUTCOMES = ["done", "refused"] as const;
export type AccessEventOutcome = (typeof ACCESS_EVENT_OUTCOMES)[number];

/** What `targetId` points at: an account, a role, or nothing for an export. */
export const ACCESS_TARGET_TYPES = ["user", "role", "export"] as const;
export type AccessTargetType = (typeof ACCESS_TARGET_TYPES)[number];

const count = z.number().int().nonnegative();
const roleRef = z.object({ id: z.string(), name: z.string() });
const recordedKeys = z.array(z.string());
const passwordMode = z.enum(["generate", "type"]);

const DETAIL_SCHEMAS = {
  "user.created": z.object({ roleId: z.string().nullable(), roleName: z.string().nullable(), passwordMode }),
  "user.role_changed": z.object({
    from: roleRef.nullable(),
    to: roleRef.nullable(),
    // The migration's rows end no sessions and leave it out.
    sessionsEnded: count.optional(),
    via: z.enum(["admin", "migration", "break-glass"]),
  }),
  "user.disabled": z.object({ sessionsEnded: count }),
  "user.enabled": z.object({}),
  "user.password_reset": z.object({ mode: passwordMode, via: z.enum(["admin", "break-glass"]) }),
  "user.signed_out": z.object({ sessionsEnded: count, via: z.enum(["users", "customers"]) }),
  "user.deleted": z.object({ orders: count, reviews: count }),
  "role.created": z.object({ permissions: recordedKeys, fromRoleId: z.string().nullable() }),
  "role.updated": z.object({
    name: z.object({ from: z.string(), to: z.string() }).optional(),
    descriptionChanged: z.boolean(),
    added: recordedKeys,
    removed: recordedKeys,
    version: z.number().int(),
    members: count,
  }),
  "role.deleted": z.object({ permissions: recordedKeys }),
  "account.password_changed": z.object({ via: z.enum(["settings", "reset_link"]) }),
  "data.exported": z.object({ kind: z.literal("newsletter"), rows: count, filters: z.record(z.string(), z.string()) }),
  "access.refused": z.object({
    attempted: z.enum(ACCESS_EVENT_ACTIONS),
    reason: z.enum(DENY_REASONS),
    /** The role being assigned or created, when there is one: "tried to assign Admin". */
    roleName: z.string().optional(),
  }),
  "seed.staff_seeded": z.object({ roleId: z.string(), roleName: z.string(), via: z.enum(["seed", "command"]) }),
  "audit.erased": z.object({}),
} satisfies Record<AccessEventAction, z.ZodType>;

export type AccessEventDetails<TAction extends AccessEventAction = AccessEventAction> = z.infer<
  (typeof DETAIL_SCHEMAS)[TAction]
>;

/** A row's action with its details, typed together. */
export type AccessEventRecord = {
  [TAction in AccessEventAction]: { action: TAction; details: AccessEventDetails<TAction> };
}[AccessEventAction];

export function isAccessEventAction(value: string): value is AccessEventAction {
  return (ACCESS_EVENT_ACTIONS as readonly string[]).includes(value);
}

/** The row's details checked against its action, or null when either is unreadable. */
export function parseAccessEvent(action: string, details: unknown): AccessEventRecord | null {
  if (!isAccessEventAction(action)) return null;
  const parsed = DETAIL_SCHEMAS[action].safeParse(details);
  return parsed.success ? ({ action, details: parsed.data } as AccessEventRecord) : null;
}

const possessive = (name: string) => `${name}'s`;
const plural = (amount: number, noun: string) => `${amount} ${noun}${amount === 1 ? "" : "s"}`;

/** What happened, when the details cannot say more. */
const PLAIN: Readonly<Record<AccessEventAction, (target: string) => string>> = {
  "user.created": (target) => `Created ${possessive(target)} account`,
  "user.role_changed": (target) => `Changed ${possessive(target)} role`,
  "user.disabled": (target) => `Disabled sign-in for ${target}`,
  "user.enabled": (target) => `Enabled sign-in for ${target}`,
  "user.password_reset": (target) => `Reset ${possessive(target)} password`,
  "user.signed_out": (target) => `Signed ${target} out everywhere`,
  "user.deleted": (target) => `Deleted ${possessive(target)} account`,
  "role.created": (target) => `Created the ${target} role`,
  "role.updated": (target) => `Changed the ${target} role`,
  "role.deleted": (target) => `Deleted the ${target} role`,
  "account.password_changed": () => "Changed their own password",
  "data.exported": () => "Exported newsletter subscribers",
  "access.refused": () => "Refused an access change",
  "seed.staff_seeded": (target) => `Seeded ${possessive(target)} staff account`,
  "audit.erased": () => "Erased a person's name and email from this log",
};

/** What a refused attempt tried: "Refused: tried to <this> (<reason>)". */
const ATTEMPTS: Readonly<Partial<Record<AccessEventAction, (target: string, roleName?: string) => string>>> = {
  "user.created": (_target, roleName) => (roleName ? `create an account as ${roleName}` : "create an account"),
  "user.role_changed": (target, roleName) =>
    roleName ? `assign ${roleName} to ${target}` : `change ${possessive(target)} role`,
  "user.disabled": (target) => `disable ${target}`,
  "user.enabled": (target) => `enable ${target}`,
  "user.password_reset": (target) => `reset ${possessive(target)} password`,
  "user.signed_out": (target) => `sign ${target} out everywhere`,
  "user.deleted": (target) => `delete ${possessive(target)} account`,
  "role.created": (target, roleName) => `create the ${roleName ?? target} role`,
  "role.updated": (target) => `change the ${target} role`,
  "role.deleted": (target) => `delete the ${target} role`,
};

const REFUSAL_REASONS: Readonly<Record<DenyReason, string>> = {
  self: "their own account",
  owner_only: "Owners only",
  outranked: "not below their access",
  role_above_you: "above their access",
  own_role: "their own role",
  owner_role_fixed: "the Owner role is fixed",
  last_owner: "the last active Owner",
  role_in_use: "the role has members",
  remove_role_first: "still holds a staff role",
  wrong_password: "wrong password",
  stale: "changed meanwhile",
};

const BREAK_GLASS = " from the command line";

function describeRoleChange(target: string, details: AccessEventDetails<"user.role_changed">): string {
  const suffix = details.via === "break-glass" ? BREAK_GLASS : "";
  const { from, to } = details;
  if (from && to) return `Changed ${possessive(target)} role from ${from.name} to ${to.name}${suffix}`;
  if (to) return `Gave ${target} the ${to.name} role${suffix}`;
  if (from) return `Removed ${possessive(target)} ${from.name} role${suffix}`;
  return PLAIN["user.role_changed"](target);
}

function describeRoleUpdate(target: string, details: AccessEventDetails<"role.updated">): string {
  const changes = [
    details.added.length > 0 ? `${details.added.length} added` : null,
    details.removed.length > 0 ? `${details.removed.length} removed` : null,
  ].filter((change) => change !== null);
  if (details.name) {
    const renamed = `Renamed the ${details.name.from} role to ${details.name.to}`;
    return changes.length > 0 ? `${renamed}, permissions ${changes.join(", ")}` : renamed;
  }
  if (changes.length === 0) return PLAIN["role.updated"](target);
  return `Changed the ${target} role's permissions: ${changes.join(", ")}`;
}

function describeRecord(record: AccessEventRecord, target: string): string {
  switch (record.action) {
    case "user.created":
      return record.details.roleName
        ? `Created ${possessive(target)} account as ${record.details.roleName}`
        : `Created ${possessive(target)} customer account`;
    case "user.role_changed":
      return describeRoleChange(target, record.details);
    case "user.password_reset":
      return `${PLAIN["user.password_reset"](target)}${record.details.via === "break-glass" ? BREAK_GLASS : ""}`;
    case "role.created":
      return record.details.fromRoleId ? `Duplicated a role as ${target}` : PLAIN["role.created"](target);
    case "role.updated":
      return describeRoleUpdate(target, record.details);
    case "data.exported":
      return `Exported ${plural(record.details.rows, "newsletter subscriber")}`;
    case "access.refused": {
      const attempt = ATTEMPTS[record.details.attempted]?.(target, record.details.roleName) ?? "make an access change";
      return `Refused: tried to ${attempt} (${REFUSAL_REASONS[record.details.reason]})`;
    }
    case "seed.staff_seeded":
      return `Seeded ${target} as ${record.details.roleName}`;
    default:
      return PLAIN[record.action](target);
  }
}

/** The audit log's "What": "Changed Lan Tran's role from Support to Manager". */
export function describeAccessEvent(event: { action: string; targetName: string | null; details: unknown }): string {
  const target = event.targetName ?? "an account";
  const record = parseAccessEvent(event.action, event.details);
  if (record) return describeRecord(record, target);
  return isAccessEventAction(event.action) ? PLAIN[event.action](target) : "Recorded an access change";
}
