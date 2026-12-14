/**
 * `npm run db:grant-owner -- --email <address> [--remote] [--reset-password]`: break-glass. Production
 * mail is the console provider, so an Owner locked out of the admin has no reset link to fall back on.
 *
 * - Makes an existing account an Owner, enables its sign-in again and syncs the 0.3 admin flag.
 * - With --reset-password, sets a new password read from a hidden prompt on the terminal (never from
 *   the arguments or the environment), ends the account's sessions and withdraws its reset links.
 * - Records each change in the access audit trail with "Command line" as the actor and `via:
 *   "break-glass"`, in the same transaction as the change.
 * - Refuses a database that is not local without --remote.
 *
 * It prints email addresses and role names only, never a password.
 */
import { parseArgs } from "node:util";

import { legacyRoleFor } from "@/domain/access/legacy-role";
import { OWNER_ROLE_ID } from "@/domain/access/presets";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { DatabaseProvider } from "@/lib/database-url";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/account";
import { emailSchema } from "@/lib/validation/engagement";

import { COMMAND_LINE_ACTOR_NAME, scriptAccessEventRow, type ScriptAccessEvent } from "../../prisma/seed-data/support/audit";
import { PUBLIC_DEMO_PASSWORDS } from "../../prisma/seed-data/support/logins";
import { hashNewPassword } from "../../prisma/seed-data/support/passwords";

import {
  NOT_A_TERMINAL_MESSAGE,
  ScriptError,
  describeTarget,
  isEntryPoint,
  lockAccessWrites,
  processIo,
  readHiddenLine,
  readScriptTarget,
  runAsScript,
  type ScriptIo,
} from "./script-support";

const USAGE = "npm run db:grant-owner -- --email <address> [--remote] [--reset-password]";
const TRANSACTION_TIMEOUT_MS = 15_000;

/** The prompt, besides what every script reads: tests answer it without a terminal. */
export interface GrantOwnerIo extends ScriptIo {
  /** True when the prompt can hide what is typed: standard input is a terminal. */
  canPrompt: boolean;
  /** Asks the question and reads one hidden line. */
  readPassword: (question: string) => Promise<string>;
}

export function grantOwnerProcessIo(): GrantOwnerIo {
  return { ...processIo(), canPrompt: process.stdin.isTTY === true, readPassword: (question) => readHiddenLine(question) };
}

export interface GrantOwnerOptions {
  email: string;
  remote: boolean;
  resetPassword: boolean;
}

export interface GrantOwnerReport {
  email: string;
  /** The role held before, or null for a customer. */
  previousRole: string | null;
  roleChanged: boolean;
  /** Sign-in was disabled and is enabled again. */
  enabled: boolean;
  passwordReset: boolean;
  sessionsEnded: number;
  resetLinksWithdrawn: number;
}

function readOptions(argv: readonly string[]): GrantOwnerOptions {
  let values: { email?: string; remote: boolean; "reset-password": boolean };
  try {
    ({ values } = parseArgs({
      args: [...argv],
      options: {
        email: { type: "string" },
        remote: { type: "boolean", default: false },
        "reset-password": { type: "boolean", default: false },
      },
      strict: true,
    }));
  } catch {
    // The parser's message quotes what was typed: never echoed, in case that was a password.
    throw new ScriptError(`Unknown option or unexpected argument (a password is never an argument). Usage: ${USAGE}`);
  }
  if (values.email === undefined) throw new ScriptError(`--email is required. Usage: ${USAGE}`);
  const email = emailSchema.safeParse(values.email);
  if (!email.success) throw new ScriptError("--email is not a valid email address.");
  return { email: email.data, remote: values.remote, resetPassword: values["reset-password"] };
}

/** Ask twice and check against the password policy. Nothing has been written yet when this throws. */
async function readNewPassword(io: GrantOwnerIo, remote: boolean): Promise<string> {
  const password = await io.readPassword("New password (hidden): ");
  const again = await io.readPassword("The same password again: ");
  if (password !== again) throw new ScriptError("The two passwords differ. Nothing was changed.");
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    throw new ScriptError(`Use ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters. Nothing was changed.`);
  }
  if (remote && PUBLIC_DEMO_PASSWORDS.includes(password)) {
    throw new ScriptError("That is a public demo password, which --remote refuses. Nothing was changed.");
  }
  return password;
}

const ACCOUNT_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  disabledAt: true,
  staffMembership: { select: { staffRole: { select: { id: true, name: true } } } },
} as const satisfies Prisma.UserSelect;

/**
 * Make the account an active Owner and, given a new password hash, reset its password: one
 * transaction under the admin's access lock, with an audit row per change.
 *
 * A new password set here is the one the person at the terminal chose for the account, as with a reset
 * link, so it is not marked for a change at the next sign-in.
 */
export async function grantOwner(
  client: PrismaClient,
  input: { email: string; passwordHash: string | null; provider: DatabaseProvider; now: Date },
): Promise<GrantOwnerReport> {
  return client.$transaction(
    async (tx) => {
      await lockAccessWrites(tx, input.provider);
      const owner = await tx.staffRole.findUnique({ where: { id: OWNER_ROLE_ID }, select: { id: true, name: true } });
      if (!owner) throw new ScriptError("The Owner role is missing. Apply the migrations first (npm run db:deploy).");
      const account = await tx.user.findUnique({ where: { email: input.email }, select: ACCOUNT_SELECT });
      if (!account) throw new ScriptError(`No account uses ${input.email}.`);

      const held = account.staffMembership?.staffRole ?? null;
      const roleChanged = held?.id !== OWNER_ROLE_ID;
      const enabled = account.disabledAt !== null;
      const mirror = legacyRoleFor({ isOwner: true, isDisabled: false });
      const events: ScriptAccessEvent[] = [];

      if (roleChanged) {
        const membership = { roleId: owner.id, assignedAt: input.now, assignedById: null };
        await tx.staffMember.upsert({ where: { userId: account.id }, create: { userId: account.id, ...membership }, update: membership });
        // Gaining the Owner role ends no session: more access applies from the next request.
        const from = held ? { id: held.id, name: held.name } : null;
        events.push({ action: "user.role_changed", details: { from, to: owner, sessionsEnded: 0, via: "break-glass" } });
      }
      if (enabled) events.push({ action: "user.enabled", details: {} });
      if (roleChanged || enabled || account.role !== mirror || input.passwordHash !== null) {
        const password = input.passwordHash === null ? {} : { passwordHash: input.passwordHash, passwordChangeRequired: false };
        await tx.user.update({ where: { id: account.id }, data: { disabledAt: null, role: mirror, ...password } });
      }
      let sessionsEnded = 0;
      let resetLinksWithdrawn = 0;
      if (input.passwordHash !== null) {
        sessionsEnded = (await tx.session.deleteMany({ where: { userId: account.id } })).count;
        resetLinksWithdrawn = (await tx.passwordResetToken.deleteMany({ where: { userId: account.id } })).count;
        events.push({ action: "user.password_reset", details: { mode: "type", via: "break-glass" } });
      }
      const target = { type: "user" as const, id: account.id, firstName: account.firstName, lastName: account.lastName, email: account.email };
      if (events.length > 0) {
        await tx.accessEvent.createMany({ data: events.map((event) => scriptAccessEventRow(event, COMMAND_LINE_ACTOR_NAME, target, input.now)) });
      }
      return {
        email: account.email,
        previousRole: held?.name ?? null,
        roleChanged,
        enabled,
        passwordReset: input.passwordHash !== null,
        sessionsEnded,
        resetLinksWithdrawn,
      };
    },
    { timeout: TRANSACTION_TIMEOUT_MS },
  );
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function reportLines(report: GrantOwnerReport): string[] {
  const lines = [
    report.roleChanged
      ? `${report.email} is now an Owner (was ${report.previousRole ?? "a customer"}).`
      : `${report.email} already holds the Owner role.`,
  ];
  if (report.enabled) lines.push("Its sign-in was disabled and is enabled again.");
  if (report.passwordReset) {
    lines.push(
      `The new password is set: ${plural(report.sessionsEnded, "session")} ended, ` +
        `${plural(report.resetLinksWithdrawn, "reset link")} withdrawn.`,
    );
  }
  return lines;
}

/** The whole command: arguments, target checks, the prompt, the write and the report. */
export async function runGrantOwner(argv: readonly string[], io: GrantOwnerIo): Promise<GrantOwnerReport> {
  const options = readOptions(argv);
  const target = readScriptTarget(io.env, { remote: options.remote });
  if (options.resetPassword && !io.canPrompt) throw new ScriptError(NOT_A_TERMINAL_MESSAGE);

  const client = io.connect(target.databaseUrl);
  let report: GrantOwnerReport;
  try {
    // Look the account up before asking for a password, so a mistyped address fails at once.
    if (!(await client.user.findUnique({ where: { email: options.email }, select: { id: true } }))) {
      throw new ScriptError(`No account uses ${options.email}.`);
    }
    const passwordHash = options.resetPassword ? await hashNewPassword(await readNewPassword(io, options.remote)) : null;
    report = await grantOwner(client, { email: options.email, passwordHash, provider: target.provider, now: new Date() });
  } finally {
    await client.$disconnect();
  }
  io.log(`Break-glass on ${describeTarget(target)}:`);
  for (const line of reportLines(report)) io.log(`  ${line}`);
  return report;
}

if (isEntryPoint(import.meta.url)) {
  runAsScript("db:grant-owner", async () => {
    await runGrantOwner(process.argv.slice(2), grantOwnerProcessIo());
  });
}
