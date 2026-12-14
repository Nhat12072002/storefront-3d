/**
 * The sign-ins the demo hands out, read from the environment (see .env.example):
 * - the store admin, an Owner: SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD;
 * - the demo customer: SEED_CUSTOMER_EMAIL and SEED_CUSTOMER_PASSWORD;
 * - optionally one test account per staff preset below Owner: SEED_STAFF_PASSWORD for all of them, or
 *   SEED_STAFF_<ROLE>_PASSWORD for one, with SEED_STAFF_<ROLE>_EMAIL to change its address.
 *
 * Error messages name the variables, never their values, so a failed run cannot print a password.
 */
import { OWNER_ROLE_ID, PRESET_ROLES } from "@/domain/access/presets";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/account";
import { emailSchema } from "@/lib/validation/engagement";

import type { SeedTarget } from "./client";
import { SeedConfigError } from "./errors";

export interface SeedLogin {
  email: string;
  password: string;
}

/** A staff test account: its preset, its address, and the variable its password came from. */
export interface SeedStaffLogin extends SeedLogin {
  roleId: string;
  roleName: string;
  /** Named in messages instead of the password itself. */
  passwordVariable: string;
}

export interface SeedLogins {
  admin: SeedLogin;
  customer: SeedLogin;
  /** The configured staff test accounts, in STAFF_SEED_ROLES order. Presets without a password are left out. */
  staff: SeedStaffLogin[];
}

/** A staff preset that gets a test account: the <ROLE> of its variables and its default local part. */
export interface StaffSeedRole {
  roleId: string;
  roleName: string;
  variable: string;
  localPart: string;
}

const VARIABLES = {
  adminEmail: "SEED_ADMIN_EMAIL",
  adminPassword: "SEED_ADMIN_PASSWORD",
  customerEmail: "SEED_CUSTOMER_EMAIL",
  customerPassword: "SEED_CUSTOMER_PASSWORD",
} as const;

/** The one password every staff test account uses unless its own variable is set. */
export const SHARED_STAFF_PASSWORD_VARIABLE = "SEED_STAFF_PASSWORD";

/**
 * The passwords .env.example and the docs publish. Fine on a laptop; `db:seed:staff --remote` and a
 * seed of a database that is not local refuse them, with no override, because anyone who read the
 * repository could sign in with them.
 */
export const PUBLIC_DEMO_PASSWORDS: readonly string[] = ["sotto-admin-demo", "sotto-listener-demo", "sotto-staff-demo"];

function presetName(roleId: string): string {
  const preset = PRESET_ROLES.find((role) => role.id === roleId);
  if (!preset) throw new Error(`No preset role has the id ${roleId}.`);
  return preset.name;
}

function staffRole(roleId: string, variable: string, localPart: string): StaffSeedRole {
  return { roleId, roleName: presetName(roleId), variable, localPart };
}

/** The role the seeded admin holds, as the summary names it. */
export const OWNER_ROLE_NAME = presetName(OWNER_ROLE_ID);

/** Every preset below Owner, in the order the roles list shows them. The Owner is the seeded admin. */
export const STAFF_SEED_ROLES: readonly StaffSeedRole[] = [
  staffRole("role-admin", "ADMIN", "staff-admin"),
  staffRole("role-manager", "MANAGER", "manager"),
  staffRole("role-catalog", "CATALOG", "catalog"),
  staffRole("role-warehouse", "WAREHOUSE", "warehouse"),
  staffRole("role-support", "SUPPORT", "support"),
  staffRole("role-viewer", "VIEWER", "viewer"),
];

export function staffVariables(role: StaffSeedRole): { email: string; password: string } {
  return { email: `SEED_STAFF_${role.variable}_EMAIL`, password: `SEED_STAFF_${role.variable}_PASSWORD` };
}

/** What to set for a preset that was skipped: "set SEED_STAFF_PASSWORD or SEED_STAFF_SUPPORT_PASSWORD". */
export function skippedStaffHint(role: StaffSeedRole): string {
  return `set ${SHARED_STAFF_PASSWORD_VARIABLE} or ${staffVariables(role).password}`;
}

function readEmail(env: NodeJS.ProcessEnv, name: string): string {
  const parsed = emailSchema.safeParse(env[name] ?? "");
  if (!parsed.success) throw new SeedConfigError(`${name} is not a valid email address.`);
  return parsed.data;
}

/** A variable's value, or null when it is unset or blank. Passwords are used as typed, never trimmed. */
function readOptional(env: NodeJS.ProcessEnv, name: string): string | null {
  const value = env[name];
  return value === undefined || value.trim() === "" ? null : value;
}

function domainOf(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1);
}

function assertPasswordLength(password: string, variable: string): void {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new SeedConfigError(`${variable} must be at least ${PASSWORD_MIN_LENGTH} characters long.`);
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    throw new SeedConfigError(`${variable} must be at most ${PASSWORD_MAX_LENGTH} characters long.`);
  }
}

/** An address and the words that say where it came from, for the message when two of them clash. */
interface ClaimedEmail {
  email: string;
  source: string;
}

function assertDistinctEmails(claims: readonly ClaimedEmail[]): void {
  const seen = new Map<string, string>();
  for (const { email, source } of claims) {
    const earlier = seen.get(email);
    if (earlier) {
      throw new SeedConfigError(`${earlier} and ${source} give the same address: every seeded account needs its own.`);
    }
    seen.set(email, source);
  }
}

function readStaffLogin(env: NodeJS.ProcessEnv, role: StaffSeedRole, defaultDomain: string | null): (SeedStaffLogin & ClaimedEmail) | null {
  const variables = staffVariables(role);
  const ownPassword = readOptional(env, variables.password);
  const password = ownPassword ?? readOptional(env, SHARED_STAFF_PASSWORD_VARIABLE);
  const passwordVariable = ownPassword === null ? SHARED_STAFF_PASSWORD_VARIABLE : variables.password;
  const hasOwnEmail = readOptional(env, variables.email) !== null;
  if (password === null) {
    if (!hasOwnEmail) return null;
    throw new SeedConfigError(
      `${variables.email} is set but neither ${variables.password} nor ${SHARED_STAFF_PASSWORD_VARIABLE} is: ` +
        `set one of them, or unset ${variables.email}.`,
    );
  }
  assertPasswordLength(password, passwordVariable);
  if (hasOwnEmail) {
    return { ...role, email: readEmail(env, variables.email), password, passwordVariable, source: variables.email };
  }
  if (defaultDomain === null) {
    throw new SeedConfigError(
      `Set ${variables.email}, or ${VARIABLES.adminEmail} for the default address ${role.localPart}@<its domain>.`,
    );
  }
  const email = `${role.localPart}@${defaultDomain}`;
  return { ...role, email, password, passwordVariable, source: `the default address of ${variables.email}` };
}

function withoutSource({ roleId, roleName, email, password, passwordVariable }: SeedStaffLogin & ClaimedEmail): SeedStaffLogin {
  return { roleId, roleName, email, password, passwordVariable };
}

function readStaffClaims(env: NodeJS.ProcessEnv, defaultDomain: string | null): Array<SeedStaffLogin & ClaimedEmail> {
  return STAFF_SEED_ROLES.flatMap((role) => readStaffLogin(env, role, defaultDomain) ?? []);
}

/**
 * The staff test accounts the environment asks for. A preset with no password is skipped; default
 * addresses are `<local part>@` the domain of SEED_ADMIN_EMAIL (staff-admin@sotto.example, ...), so
 * `npm run db:seed:staff` reads them without needing the customer's variables. Throws a SeedConfigError
 * naming the variable at fault.
 */
export function readStaffLogins(env: NodeJS.ProcessEnv): SeedStaffLogin[] {
  const defaultDomain = readOptional(env, VARIABLES.adminEmail) === null ? null : domainOf(readEmail(env, VARIABLES.adminEmail));
  const claims = readStaffClaims(env, defaultDomain);
  assertDistinctEmails(claims);
  return claims.map(withoutSource);
}

/** Throws a SeedConfigError listing every missing variable, or naming the one that is malformed. */
export function readSeedLogins(env: NodeJS.ProcessEnv): SeedLogins {
  const missing = Object.values(VARIABLES).filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new SeedConfigError(
      `Set ${missing.join(", ")} before seeding (see .env.example). They are the sign-ins of the demo admin and customer.`,
    );
  }
  const admin = { email: readEmail(env, VARIABLES.adminEmail), password: env[VARIABLES.adminPassword] ?? "" };
  const customer = { email: readEmail(env, VARIABLES.customerEmail), password: env[VARIABLES.customerPassword] ?? "" };
  if (admin.email === customer.email) {
    throw new SeedConfigError(`${VARIABLES.adminEmail} and ${VARIABLES.customerEmail} must be different addresses.`);
  }
  const staff = readStaffClaims(env, domainOf(admin.email));
  assertDistinctEmails([
    { email: admin.email, source: VARIABLES.adminEmail },
    { email: customer.email, source: VARIABLES.customerEmail },
    ...staff,
  ]);
  return { admin, customer, staff: staff.map(withoutSource) };
}

/**
 * A seed of a database that is not local (SEED_FORCE=1) refuses a public demo password for any sign-in
 * it creates: the admin, an Owner, the customer, and the staff test accounts, an Admin among them. A
 * .env copied from .env.example holds them all. Names the variables, never a value.
 */
export function assertNoPublicSeedPasswords(target: Pick<SeedTarget, "isLocal">, logins: SeedLogins): void {
  if (target.isLocal) return;
  const used = [
    { password: logins.admin.password, passwordVariable: VARIABLES.adminPassword },
    { password: logins.customer.password, passwordVariable: VARIABLES.customerPassword },
    ...logins.staff,
  ];
  const exposed = [...new Set(used.filter((login) => PUBLIC_DEMO_PASSWORDS.includes(login.password)).map((login) => login.passwordVariable))];
  if (exposed.length === 0) return;
  throw new SeedConfigError(
    `${exposed.join(", ")} ${exposed.length === 1 ? "holds" : "hold"} a public demo password, which a seed of a database ` +
      "that is not local refuses. Set strong passwords for this run.",
  );
}

/** One summary line: a role (or "Customer") and an address, or why a staff preset was skipped. */
export interface SignInLine {
  role: string;
  text: string;
}

/** What the seed prints about the sign-ins: roles and addresses only, never a password. */
export function describeSignIns(logins: SeedLogins): SignInLine[] {
  const staff = STAFF_SEED_ROLES.map((role): SignInLine => {
    const login = logins.staff.find((candidate) => candidate.roleId === role.roleId);
    return { role: role.roleName, text: login ? login.email : `skipped (${skippedStaffHint(role)})` };
  });
  return [{ role: OWNER_ROLE_NAME, text: logins.admin.email }, { role: "Customer", text: logins.customer.email }, ...staff];
}
