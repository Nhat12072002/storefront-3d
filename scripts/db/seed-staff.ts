/**
 * `npm run db:seed:staff [-- --remote]`: add one test account per staff preset to a database that is
 * kept, production included, without the demo seed's wipe.
 *
 * - Inserts any preset role that is missing, and never overwrites one that staff edited.
 * - Creates each configured staff test account (the SEED_STAFF_* variables, as `npm run db:seed` reads
 *   them) whose address is free, with its preset, and leaves an existing account as it is.
 * - Records each creation in the access audit trail, with "Command line" as the actor.
 * - Refuses a database that is not local without `--remote`, and with `--remote` refuses the public
 *   demo passwords of .env.example and one password for two accounts: production accounts get strong
 *   passwords of their own, with no override.
 *
 * It prints email addresses and role names only, never a password.
 */
import { parseArgs } from "node:util";

import { legacyRoleFor } from "@/domain/access/legacy-role";
import { OWNER_ROLE_ID, PRESET_ROLES } from "@/domain/access/presets";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { DatabaseProvider } from "@/lib/database-url";

import { staffTestProfile } from "../../prisma/seed-data/people/accounts";
import { COMMAND_LINE_ACTOR_NAME, scriptAccessEventRow } from "../../prisma/seed-data/support/audit";
import {
  PUBLIC_DEMO_PASSWORDS,
  STAFF_SEED_ROLES,
  readStaffLogins,
  skippedStaffHint,
  staffVariables,
  type SeedStaffLogin,
} from "../../prisma/seed-data/support/logins";
import { hashNewPassword } from "../../prisma/seed-data/support/passwords";

import {
  ScriptError,
  describeTarget,
  isEntryPoint,
  lockAccessWrites,
  processIo,
  readScriptTarget,
  runAsScript,
  type ScriptIo,
} from "./script-support";

const USAGE = "npm run db:seed:staff [-- --remote]";
const TRANSACTION_TIMEOUT_MS = 30_000;

/** A staff test account to create: its preset and its sign-in, the password already hashed. */
export interface StaffAccountToSeed {
  roleId: string;
  email: string;
  passwordHash: string;
}

/** What happened to one account: created, already there, or held back because its role is missing. */
export type StaffAccountOutcome = "created" | "exists" | "role_missing";

export interface SeedStaffReport {
  /** Preset roles that were missing and are back, by name. */
  restoredRoles: string[];
  /** Preset roles that are missing and could not come back: another role holds the name. */
  blockedRoles: string[];
  accounts: Array<{ roleId: string; roleName: string; email: string; outcome: StaffAccountOutcome }>;
}

type Tx = Prisma.TransactionClient;
type AuditRow = Prisma.AccessEventCreateManyInput;

/**
 * Create the preset roles that are not there, as presets.ts defines them. One that exists is left
 * alone whatever staff made of it. One whose name another role took in the meantime stays missing:
 * renaming that role is for an Owner to decide, in the admin.
 */
async function restorePresetRoles(tx: Tx, now: Date, events: AuditRow[]): Promise<Pick<SeedStaffReport, "restoredRoles" | "blockedRoles">> {
  const existing = await tx.staffRole.findMany({ select: { id: true, nameKey: true } });
  const ids = new Set(existing.map((role) => role.id));
  const nameKeys = new Set(existing.map((role) => role.nameKey));
  const restoredRoles: string[] = [];
  const blockedRoles: string[] = [];
  for (const preset of PRESET_ROLES) {
    if (ids.has(preset.id)) continue;
    if (nameKeys.has(preset.nameKey)) {
      blockedRoles.push(preset.name);
      continue;
    }
    const { id, name, nameKey, description } = preset;
    await tx.staffRole.create({ data: { id, name, nameKey, description, permissions: [...preset.permissions] } });
    events.push(
      scriptAccessEventRow(
        { action: "role.created", details: { permissions: [...preset.permissions], fromRoleId: null } },
        COMMAND_LINE_ACTOR_NAME,
        { type: "role", id, name },
        now,
      ),
    );
    restoredRoles.push(name);
  }
  return { restoredRoles, blockedRoles };
}

async function seedAccount(tx: Tx, account: StaffAccountToSeed, now: Date, events: AuditRow[]): Promise<SeedStaffReport["accounts"][number]> {
  const role = await tx.staffRole.findUnique({ where: { id: account.roleId }, select: { id: true, name: true } });
  const presetName = PRESET_ROLES.find((preset) => preset.id === account.roleId)?.name ?? account.roleId;
  const report = { roleId: account.roleId, roleName: role?.name ?? presetName, email: account.email };
  if (!role) return { ...report, outcome: "role_missing" };
  if (await tx.user.findUnique({ where: { email: account.email }, select: { id: true } })) return { ...report, outcome: "exists" };

  const profile = staffTestProfile(account.roleId);
  const user = await tx.user.create({
    data: {
      email: account.email,
      passwordHash: account.passwordHash,
      firstName: profile.firstName,
      lastName: profile.lastName,
      phone: profile.phone,
      // The 0.3 admin flag, mirrored from the role: never what anything authorizes on.
      role: legacyRoleFor({ isOwner: role.id === OWNER_ROLE_ID, isDisabled: false }),
      // The operator chose the password, so it does not have to be changed at the first sign-in.
      passwordChangeRequired: false,
      marketingOptIn: profile.marketingOptIn,
      createdAt: now,
      staffMembership: { create: { roleId: role.id, assignedAt: now, assignedById: null } },
    },
    select: { id: true, firstName: true, lastName: true, email: true },
  });
  events.push(
    scriptAccessEventRow(
      { action: "seed.staff_seeded", details: { roleId: role.id, roleName: role.name, via: "command" } },
      COMMAND_LINE_ACTOR_NAME,
      { type: "user", ...user },
      now,
    ),
  );
  return { ...report, outcome: "created" };
}

/**
 * Restore missing presets and create the accounts, in one transaction under the admin's access lock:
 * all of it is written with its audit rows, or none of it.
 */
export async function seedStaffAccounts(
  client: PrismaClient,
  accounts: readonly StaffAccountToSeed[],
  options: { provider: DatabaseProvider; now: Date },
): Promise<SeedStaffReport> {
  return client.$transaction(
    async (tx) => {
      await lockAccessWrites(tx, options.provider);
      const events: AuditRow[] = [];
      const roles = await restorePresetRoles(tx, options.now, events);
      const results: SeedStaffReport["accounts"] = [];
      for (const account of accounts) results.push(await seedAccount(tx, account, options.now, events));
      if (events.length > 0) await tx.accessEvent.createMany({ data: events });
      return { ...roles, accounts: results };
    },
    { timeout: TRANSACTION_TIMEOUT_MS },
  );
}

function readFlags(argv: readonly string[]): { remote: boolean } {
  try {
    const { values } = parseArgs({ args: [...argv], options: { remote: { type: "boolean", default: false } }, strict: true });
    return { remote: values.remote };
  } catch {
    // The parser's message quotes what was typed: never echoed, in case that was a password.
    throw new ScriptError(`Unknown option or unexpected argument. Usage: ${USAGE}`);
  }
}

/** With --remote, a password anyone who read the repository knows is refused, whatever the target. */
function assertNoPublicPasswords(logins: readonly SeedStaffLogin[]): void {
  const exposed = [...new Set(logins.filter((login) => PUBLIC_DEMO_PASSWORDS.includes(login.password)).map((login) => login.passwordVariable))];
  if (exposed.length > 0) {
    throw new ScriptError(
      `${exposed.join(", ")} holds a public demo password, which --remote refuses. Set a strong password for this run.`,
    );
  }
}

/** The variable that gives `login`'s preset a password of its own: SEED_STAFF_<ROLE>_PASSWORD. */
function ownPasswordVariable(login: SeedStaffLogin): string {
  const role = STAFF_SEED_ROLES.find((candidate) => candidate.roleId === login.roleId);
  return role ? staffVariables(role).password : login.passwordVariable;
}

/**
 * With --remote, no two accounts share a password: SEED_STAFF_PASSWORD alone gives one password to the
 * Admin test account and every role below it, so a single leak would open them all. Each account
 * needs its own SEED_STAFF_<ROLE>_PASSWORD. Names the variables, never a value.
 */
function assertOwnPasswords(logins: readonly SeedStaffLogin[]): void {
  const holders = new Map<string, SeedStaffLogin[]>();
  for (const login of logins) holders.set(login.password, [...(holders.get(login.password) ?? []), login]);
  const shared = [...holders.values()].filter((group) => group.length > 1).flat();
  if (shared.length === 0) return;
  const sources = [...new Set(shared.map((login) => login.passwordVariable))];
  throw new ScriptError(
    `${sources.join(", ")} ${sources.length === 1 ? "gives" : "give"} more than one staff test account the same password, ` +
      `which --remote refuses. Set ${shared.map(ownPasswordVariable).join(", ")} to a different strong password each.`,
  );
}

const OUTCOME_TEXT: Readonly<Record<StaffAccountOutcome, string>> = {
  created: "created",
  exists: "exists, left unchanged",
  role_missing: "not created: its role is missing",
};

/** A line per preset: the role's name as the database has it now, then the account or why there is none. */
function reportLines(report: SeedStaffReport): string[] {
  const emailWidth = Math.max(0, ...report.accounts.map((account) => account.email.length));
  const rows = STAFF_SEED_ROLES.map((role) => {
    const account = report.accounts.find((candidate) => candidate.roleId === role.roleId);
    if (!account) return { name: role.roleName, text: `skipped (${skippedStaffHint(role)})` };
    return { name: account.roleName, text: `${account.email.padEnd(emailWidth)}  ${OUTCOME_TEXT[account.outcome]}` };
  });
  const width = Math.max(...rows.map((row) => row.name.length));
  const lines = rows.map((row) => `  ${row.name.padEnd(width)}  ${row.text}`);
  if (report.restoredRoles.length > 0) lines.push(`Restored the missing preset roles: ${report.restoredRoles.join(", ")}.`);
  if (report.blockedRoles.length > 0) {
    lines.push(`Left missing, because another role has the name: ${report.blockedRoles.join(", ")}.`);
  }
  return lines;
}

/** The whole command: arguments, environment, target checks, hashing, the write and the report. */
export async function runSeedStaff(argv: readonly string[], io: ScriptIo): Promise<SeedStaffReport> {
  const { remote } = readFlags(argv);
  const target = readScriptTarget(io.env, { remote });
  const logins = readStaffLogins(io.env);
  if (remote) {
    assertNoPublicPasswords(logins);
    assertOwnPasswords(logins);
  }
  const accounts: StaffAccountToSeed[] = [];
  for (const login of logins) accounts.push({ roleId: login.roleId, email: login.email, passwordHash: await hashNewPassword(login.password) });

  const client = io.connect(target.databaseUrl);
  let report: SeedStaffReport;
  try {
    report = await seedStaffAccounts(client, accounts, { provider: target.provider, now: new Date() });
  } finally {
    await client.$disconnect();
  }
  io.log(`Staff test accounts on ${describeTarget(target)} (passwords from the SEED_STAFF_* variables):`);
  for (const line of reportLines(report)) io.log(line);
  return report;
}

if (isEntryPoint(import.meta.url)) {
  runAsScript("db:seed:staff", async () => {
    await runSeedStaff(process.argv.slice(2), processIo());
  });
}
