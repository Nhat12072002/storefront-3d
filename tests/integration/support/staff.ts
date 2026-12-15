/**
 * Staff accounts for the integration suites: an account per role (a preset, or a throwaway role made
 * from a key list), Owners made of existing accounts, requests sent from an account's own browser, and
 * the shapes a refusal takes.
 *
 * Wire next/headers to ./request-context in the test file (as for every request-time service), and
 * call `destroyStaff()` in afterAll. Audit rows can never be deleted, so assert on them by target id.
 */
import { randomBytes } from "node:crypto";

import { expect } from "vitest";

import {
  ALL_PERMISSIONS,
  CHANGE_PASSWORD_FIRST_MESSAGE,
  OWNER_ROLE_ID,
  closePermissions,
  implicationsOf,
  legacyRoleFor,
  roleNameKey,
  type Permission,
} from "@/domain/access";
import { SESSION_USER_SELECT } from "@/lib/auth/session-user";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { COOKIE_MAX_AGE, COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import type { AccessRequirement, PermissionRequirement } from "@/types/access";
import type { SessionUser } from "@/types/account";
import type { ActionResult, FormState } from "@/types/action";

import { CookieJar, NOT_FOUND_DIGEST, runInRequest } from "./request-context";

/** A staff account made for the test, as its session shows it, with the role it holds. */
export interface StaffFixture extends SessionUser {
  roleId: string;
}

export interface StaffOptions {
  /** Disabled since now: every session read treats it as signed out. */
  disabled?: boolean;
  /** Its password was set by staff: the admin stays closed until it is changed. */
  mustChangePassword?: boolean;
}

const runId = randomBytes(3).toString("hex");
const EMAIL_DOMAIN = `itest-staff-${runId}.example`;
const SESSION_LIFETIME_MS = COOKIE_MAX_AGE.session * 1000;

let accountCount = 0;
let roleCount = 0;
/** Throwaway roles made by this file, removed by destroyStaff. */
const madeRoleIds: string[] = [];
/** One browser per account, so a request sees the cookies the previous one left. */
const browsers = new Map<string, CookieJar>();

async function createThrowawayRole(keys: readonly Permission[]): Promise<string> {
  roleCount += 1;
  const name = `Test role ${runId}-${roleCount}`;
  const role = await db.staffRole.create({
    data: { name, nameKey: roleNameKey(name), description: "Made by an integration test.", permissions: closePermissions(keys) },
    select: { id: true },
  });
  madeRoleIds.push(role.id);
  return role.id;
}

/**
 * A staff account holding `role`: a role id (a preset's, `OWNER_ROLE_ID`), or a key list, which makes a
 * throwaway role with those keys closed under implication. The legacy `User.role` mirror is set as the
 * access services set it.
 */
export async function createStaff(role: string | readonly Permission[], options: StaffOptions = {}): Promise<StaffFixture> {
  const roleId = typeof role === "string" ? role : await createThrowawayRole(role);
  accountCount += 1;
  const label = `staff-${accountCount}`;
  const isDisabled = options.disabled ?? false;
  const user = await db.user.create({
    data: {
      email: `${label}@${EMAIL_DOMAIN}`,
      passwordHash: "not-a-real-hash",
      firstName: "Staff",
      lastName: `${label}-${runId}`,
      role: legacyRoleFor({ isOwner: roleId === OWNER_ROLE_ID, isDisabled }),
      disabledAt: isDisabled ? new Date() : null,
      passwordChangeRequired: options.mustChangePassword ?? false,
      staffMembership: { create: { roleId } },
    },
    select: SESSION_USER_SELECT,
  });
  return { ...user, roleId };
}

/** Make an existing account (a fixture's customer, say) an Owner, with the legacy mirror in step. */
export async function grantOwner(userId: string): Promise<void> {
  const { disabledAt } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { disabledAt: true } });
  await db.user.update({
    where: { id: userId },
    data: {
      role: legacyRoleFor({ isOwner: true, isDisabled: disabledAt !== null }),
      staffMembership: { upsert: { create: { roleId: OWNER_ROLE_ID }, update: { roleId: OWNER_ROLE_ID } } },
    },
  });
}

/** A session row for `userId`, as signing in makes one. Returns the cookie's token. */
export async function startSession(userId: string, expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS)): Promise<string> {
  const token = generateToken();
  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt, lastSeenAt: new Date() } });
  return token;
}

/**
 * Run `run` as one request from `account`'s own browser, or from a visitor without a session (null). The
 * browser signs in on first use, and again whenever its session cookie is gone (a request read clears
 * the cookie of a dead session: a disabled account's browser starts every call with a fresh session).
 */
export async function asAccount<T>(account: { id: string } | null, run: () => Promise<T>): Promise<T> {
  if (!account) return runInRequest(new CookieJar(), run);
  const jar = browsers.get(account.id) ?? new CookieJar();
  browsers.set(account.id, jar);
  if (!jar.has(COOKIE_NAMES.session)) jar.set(COOKIE_NAMES.session, await startSession(account.id));
  return runInRequest(jar, run);
}

function keysOf(requirement: PermissionRequirement): readonly Permission[] {
  if (typeof requirement === "string") return [requirement];
  return "allOf" in requirement ? requirement.allOf : requirement.anyOf;
}

/**
 * Every key but those the requirement names and every key that brings one of them along: the strongest
 * refusal, a role short of only what matters. A guard that checks the wrong key, or only "is staff",
 * lets it through. "owner": every key, still not an Owner.
 */
export function everythingBut(requirement: AccessRequirement): Permission[] {
  if (requirement === "staff") throw new Error('Every staff role meets "staff": there is nothing to leave out.');
  if (requirement === "owner") return [...ALL_PERMISSIONS];
  const needed = keysOf(requirement);
  const bringsNeeded = (key: Permission) => implicationsOf(key).some((implied) => needed.includes(implied));
  return ALL_PERMISSIONS.filter((key) => !needed.includes(key) && !bringsNeeded(key));
}

/** The least that meets the requirement, closed under implication (the first option of an anyOf). */
export function exactly(requirement: AccessRequirement): Permission[] {
  if (requirement === "owner") throw new Error('Only the Owner role meets "owner": use createStaff(OWNER_ROLE_ID).');
  if (requirement === "staff") return [];
  if (typeof requirement === "string") return closePermissions([requirement]);
  return closePermissions("allOf" in requirement ? requirement.allOf : requirement.anyOf.slice(0, 1));
}

/** The work rejects as `notFound()` does: a refused page or read, or a customer at an admin action. */
export async function expectNotFoundDigest(promise: Promise<unknown>): Promise<void> {
  await expect(promise).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
}

/** Staff refused: FORBIDDEN, or a form's error state, which carries only the refusal's words. */
export function expectForbidden(result: ActionResult<unknown> | FormState<unknown>): void {
  if ("ok" in result) {
    expect(result).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    return;
  }
  const message = result.message ?? "";
  expect(result.status).toBe("error");
  expect(message === CHANGE_PASSWORD_FIRST_MESSAGE || message.startsWith("Your role, "), message).toBe(true);
}

/** Remove every account and throwaway role this file made (sessions and memberships go with them). */
export async function destroyStaff(): Promise<void> {
  await db.user.deleteMany({ where: { email: { endsWith: `@${EMAIL_DOMAIN}` } } });
  // A throwaway role may have been given to an account made elsewhere (an assignment under test).
  await db.staffMember.deleteMany({ where: { roleId: { in: madeRoleIds } } });
  await db.staffRole.deleteMany({ where: { id: { in: madeRoleIds } } });
  madeRoleIds.length = 0;
  browsers.clear();
}
