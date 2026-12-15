/**
 * Wording of the audit log that src/domain/access/events.ts does not hold (it writes each row's
 * sentence): the action, outcome and target names of the filters, the facts a row's details expand
 * into, permission keys as their labels, and the log's dates. Pure, so the service, the components
 * and the tests word a row the same way. Server-side only in practice: it reads the permission
 * catalogue, which the browser never needs.
 */
import type { StatusTone } from "@/components/admin/kit/status-badge";
import { STORE } from "@/config/store";
import type { AccessEventAction, AccessEventDetails, AccessEventOutcome, AccessEventRecord } from "@/domain/access/events";
import { PERMISSIONS, isPermission } from "@/domain/access/permissions";
import type { AuditFilterAction, AuditTarget } from "@/lib/validation/admin/audit";

/** Each action as a name, standalone: the filter's options, its chip, and "Attempted" on a refusal. */
export const AUDIT_ACTION_LABELS: Readonly<Record<AccessEventAction, string>> = {
  "user.created": "Account created",
  "user.role_changed": "Account role changed",
  "user.disabled": "Sign-in disabled",
  "user.enabled": "Sign-in enabled",
  "user.signed_out": "Signed out everywhere",
  "user.deleted": "Account deleted",
  "user.password_reset": "Password reset by staff",
  "account.password_changed": "Own password changed",
  "role.created": "Role created",
  "role.updated": "Role edited",
  "role.deleted": "Role deleted",
  "data.exported": "Subscribers exported",
  "access.refused": "Access change refused",
  "seed.staff_seeded": "Staff account seeded",
  "audit.erased": "Names erased",
};

export interface AuditActionGroup {
  label: string;
  actions: readonly AuditFilterAction[];
}

/** The action filter's groups, in the order of the page's lead: accounts, passwords, roles, exports. */
export const AUDIT_ACTION_GROUPS: readonly AuditActionGroup[] = [
  {
    label: "Accounts",
    actions: ["user.created", "user.role_changed", "user.disabled", "user.enabled", "user.signed_out", "user.deleted"],
  },
  { label: "Passwords", actions: ["user.password_reset", "account.password_changed"] },
  { label: "Roles", actions: ["role.created", "role.updated", "role.deleted"] },
  { label: "Exports", actions: ["data.exported"] },
  { label: "Setup and upkeep", actions: ["seed.staff_seeded", "audit.erased"] },
];

export const AUDIT_OUTCOME_LABELS: Readonly<Record<AccessEventOutcome, string>> = {
  done: "Done",
  refused: "Refused",
};

/** A refusal is the one row a reader must not miss; done rows read as the quiet default. */
export const AUDIT_OUTCOME_TONES: Readonly<Record<AccessEventOutcome, StatusTone>> = {
  done: "positive",
  refused: "error",
};

export const AUDIT_TARGET_LABELS: Readonly<Record<AuditTarget, string>> = {
  accounts: "Accounts",
  roles: "Roles",
  exports: "Exports",
};

/** One line of a row's details: "Sessions ended" — "2". */
export interface AuditFact {
  term: string;
  description: string;
}

/** What a row's details expand into: facts in reading order, then the permissions it gave and took. */
export interface AuditEventFacts {
  facts: AuditFact[];
  /** Permission keys as recorded: a key removed from the catalogue since still shows. */
  added: string[];
  removed: string[];
}

const NO_STAFF_ROLE = "No staff role";
const COUNT_FORMAT = new Intl.NumberFormat(STORE.locale, { maximumFractionDigits: 0 });

const PASSWORD_MODES: Readonly<Record<AccessEventDetails<"user.created">["passwordMode"], string>> = {
  generate: "Generated",
  type: "Typed by staff",
};
const ROLE_CHANGE_VIA: Readonly<Record<AccessEventDetails<"user.role_changed">["via"], string>> = {
  admin: "The admin",
  migration: "The staff access migration",
  "break-glass": "The command line",
};
const RESET_VIA: Readonly<Record<AccessEventDetails<"user.password_reset">["via"], string>> = {
  admin: "The admin",
  "break-glass": "The command line",
};
const SIGN_OUT_VIA: Readonly<Record<AccessEventDetails<"user.signed_out">["via"], string>> = {
  users: "Users",
  customers: "Customers",
};
const OWN_PASSWORD_VIA: Readonly<Record<AccessEventDetails<"account.password_changed">["via"], string>> = {
  settings: "Account settings",
  reset_link: "A password reset link",
};
const SEED_VIA: Readonly<Record<AccessEventDetails<"seed.staff_seeded">["via"], string>> = {
  seed: "The database seed",
  command: "The staff seed command",
};

function fact(term: string, description: string): AuditFact {
  return { term, description };
}

function countFact(term: string, amount: number | undefined): AuditFact[] {
  return amount === undefined ? [] : [fact(term, COUNT_FORMAT.format(amount))];
}

/** An export's filters as recorded ("status: subscribed"), or that it took every row. */
function describeExportFilters(filters: Readonly<Record<string, string>>): string {
  const entries = Object.entries(filters).filter(([, value]) => value !== "");
  if (entries.length === 0) return "None: every subscriber";
  return entries.map(([name, value]) => `${name}: ${value}`).join("; ");
}

function factsOf(record: AccessEventRecord): AuditFact[] {
  switch (record.action) {
    case "user.created":
      return [
        fact("Role", record.details.roleName ?? `${NO_STAFF_ROLE} (a customer)`),
        fact("Password", PASSWORD_MODES[record.details.passwordMode]),
      ];
    case "user.role_changed":
      return [
        fact("From", record.details.from?.name ?? NO_STAFF_ROLE),
        fact("To", record.details.to?.name ?? NO_STAFF_ROLE),
        ...countFact("Sessions ended", record.details.sessionsEnded),
        fact("Made in", ROLE_CHANGE_VIA[record.details.via]),
      ];
    case "user.disabled":
      return countFact("Sessions ended", record.details.sessionsEnded);
    case "user.password_reset":
      return [fact("Password", PASSWORD_MODES[record.details.mode]), fact("Made in", RESET_VIA[record.details.via])];
    case "user.signed_out":
      return [
        ...countFact("Sessions ended", record.details.sessionsEnded),
        fact("Made in", SIGN_OUT_VIA[record.details.via]),
      ];
    case "user.deleted":
      return [...countFact("Orders", record.details.orders), ...countFact("Reviews", record.details.reviews)];
    case "role.created":
      return record.details.fromRoleId ? [fact("Started as", "A copy of another role")] : [];
    case "role.updated":
      return [
        ...(record.details.name ? [fact("Renamed", `${record.details.name.from} to ${record.details.name.to}`)] : []),
        ...(record.details.descriptionChanged ? [fact("Description", "Changed")] : []),
        ...countFact("Members at the time", record.details.members),
        ...countFact("Version", record.details.version),
      ];
    case "account.password_changed":
      return [fact("Made in", OWN_PASSWORD_VIA[record.details.via])];
    case "data.exported":
      return [...countFact("Rows", record.details.rows), fact("Filters", describeExportFilters(record.details.filters))];
    case "access.refused":
      return [
        fact("Attempted", AUDIT_ACTION_LABELS[record.details.attempted]),
        ...(record.details.roleName ? [fact("Role", record.details.roleName)] : []),
      ];
    case "seed.staff_seeded":
      return [fact("Role", record.details.roleName), fact("Made in", SEED_VIA[record.details.via])];
    case "user.enabled":
    case "role.deleted":
    case "audit.erased":
      return [];
  }
}

/** The permissions a row gave and took: a new role's keys, an edit's diff, a deleted role's keys. */
function permissionChangeOf(record: AccessEventRecord): Pick<AuditEventFacts, "added" | "removed"> {
  switch (record.action) {
    case "role.created":
      return { added: [...record.details.permissions], removed: [] };
    case "role.updated":
      return { added: [...record.details.added], removed: [...record.details.removed] };
    case "role.deleted":
      return { added: [], removed: [...record.details.permissions] };
    default:
      return { added: [], removed: [] };
  }
}

/** A parsed row's details as the log expands them (parseAccessEvent first: null means unavailable). */
export function auditEventFacts(record: AccessEventRecord): AuditEventFacts {
  return { facts: factsOf(record), ...permissionChangeOf(record) };
}

/** A recorded key's label ("See orders"); a key the catalogue no longer holds prints as recorded. */
export function permissionLabel(key: string): string {
  return isPermission(key) ? PERMISSIONS[key].label : key;
}

const TIME_ZONE = "UTC";
const DATE_FORMAT = new Intl.DateTimeFormat(STORE.locale, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: TIME_ZONE,
});
const TIME_FORMAT = new Intl.DateTimeFormat(STORE.locale, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: TIME_ZONE,
});

/** "Dec 14, 2026". */
export function formatAuditDate(iso: string): string {
  return DATE_FORMAT.format(new Date(iso));
}

/** "21:50:07 UTC": to the second, since several changes can land within a minute. */
export function formatAuditTime(iso: string): string {
  return `${TIME_FORMAT.format(new Date(iso))} ${TIME_ZONE}`;
}

/** A filter's day ("2026-12-01") as the chips print it: "Dec 1, 2026". */
export function formatAuditDay(day: string): string {
  return formatAuditDate(`${day}T00:00:00.000Z`);
}

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Largest unit first: the first one the gap fills at least once names it. */
const RELATIVE_UNITS: ReadonlyArray<readonly [Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 365 * DAY_MS],
  ["month", 30 * DAY_MS],
  ["week", 7 * DAY_MS],
  ["day", DAY_MS],
  ["hour", HOUR_MS],
  ["minute", MINUTE_MS],
];
const RELATIVE_FORMAT = new Intl.RelativeTimeFormat(STORE.locale, { numeric: "auto" });

/** "3 hours ago", "yesterday", "just now": how long before `now` the moment was, in whole units. */
export function formatRelativeTime(iso: string, now: Date): string {
  const offset = new Date(iso).getTime() - now.getTime();
  for (const [unit, size] of RELATIVE_UNITS) {
    // Whole units only, rounded toward now: 90 minutes is "1 hour ago", never "2 hours ago".
    if (Math.abs(offset) >= size) return RELATIVE_FORMAT.format(Math.trunc(offset / size), unit);
  }
  return "just now";
}
