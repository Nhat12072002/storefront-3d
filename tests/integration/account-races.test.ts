import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Hooks inside the bcrypt calls: `afterVerify` runs once a password check has its answer, before the
 * caller acts on it. That is the window bcrypt (cost 12) opens in production, a few hundred
 * milliseconds; an admin's write put there lands in it the same way every time.
 */
const hooks = vi.hoisted(() => ({ afterVerify: null as null | (() => Promise<void>) }));

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));
vi.mock("@/lib/auth/password", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/auth/password")>();
  return {
    ...real,
    verifyPassword: async (password: string, hash: string | null) => {
      const result = await real.verifyPassword(password, hash);
      const hook = hooks.afterVerify;
      hooks.afterVerify = null;
      if (hook) await hook();
      return result;
    },
  };
});

import { randomBytes } from "node:crypto";

import { OWNER_ROLE_ID } from "@/domain/access";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { SESSION_USER_SELECT } from "@/lib/auth/session-user";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import {
  INVALID_CREDENTIALS_MESSAGE,
  PASSWORD_CHANGED_ELSEWHERE_MESSAGE,
  changePassword,
  signInWithPassword,
  signOutOtherDevices,
} from "@/server/account";
import { resetUserPassword, setUserDisabled } from "@/server/admin/access/users-write";
import { fail } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { CookieJar, runInRequest } from "./support/request-context";
import { asAccount, createStaff, destroyStaff, startSession, type StaffFixture } from "./support/staff";

/**
 * Account writes that run outside the access-write lock (signing in, choosing a password, signing the
 * other devices out) against an admin's password reset, disable or enable landing while they run,
 * mostly while bcrypt does (spec 4.5, 6.3): whatever the admin's write took away stays away. Every
 * account is made for this run (its email domain carries the run id). Audit rows can never be deleted;
 * nothing here reads them.
 */

describe.skipIf(!hasSeededDatabase)("account writes against an admin's at the same moment", () => {
  const run = randomBytes(3).toString("hex");
  const domain = `itest-account-races-${run}.example`;
  const ACTOR_PASSWORD = `actor-${run}-password`;
  const PASSWORD = `holder-${run}-password`;
  let passwordHash = "";
  let owner: StaffFixture;
  let counter = 0;

  async function createCustomer(label: string) {
    counter += 1;
    return db.user.create({
      data: { email: `${label}-${counter}@${domain}`, passwordHash, firstName: "Race", lastName: `${label}-${run}` },
      select: { id: true, email: true },
    });
  }

  const liveSessions = (userId: string) => db.session.count({ where: { userId, expiresAt: { gt: new Date() } } });

  /** A sign-in from a browser of its own, whose cookies the test can read afterwards. */
  async function signIn(email: string, password: string) {
    const jar = new CookieJar();
    const result = await runInRequest(jar, () => signInWithPassword({ email, password }));
    return { result, hasCookie: jar.has(COOKIE_NAMES.session) };
  }

  beforeAll(async () => {
    passwordHash = await hashPassword(PASSWORD);
    owner = await createStaff(OWNER_ROLE_ID);
    await db.user.update({ where: { id: owner.id }, data: { passwordHash: await hashPassword(ACTOR_PASSWORD) } });
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
  });

  beforeEach(() => {
    hooks.afterVerify = null;
  });

  describe("signing in", () => {
    it("gets no session when an admin sets a new password while the old one is checked", async () => {
      const account = await createCustomer("reset");
      hooks.afterVerify = async () => {
        const reset = await asAccount(owner, () =>
          resetUserPassword({ userId: account.id, passwordMode: "generate", password: null, currentPassword: ACTOR_PASSWORD }),
        );
        expect(reset.ok).toBe(true);
      };
      const { result, hasCookie } = await signIn(account.email, PASSWORD);
      expect(result).toEqual(fail("UNAUTHENTICATED", INVALID_CREDENTIALS_MESSAGE));
      expect(hasCookie).toBe(false);
      expect(await liveSessions(account.id)).toBe(0);
      expect((await db.user.findUniqueOrThrow({ where: { id: account.id }, select: { lastLoginAt: true } })).lastLoginAt).toBeNull();
    });

    it("gets no session when an admin disables the account while the password is checked", async () => {
      const account = await createCustomer("disable");
      hooks.afterVerify = async () => {
        const disabled = await asAccount(owner, () => setUserDisabled({ userId: account.id, currentPassword: ACTOR_PASSWORD }, true));
        expect(disabled.ok).toBe(true);
      };
      const { result, hasCookie } = await signIn(account.email, PASSWORD);
      expect(result).toEqual(fail("UNAUTHENTICATED", INVALID_CREDENTIALS_MESSAGE));
      expect(hasCookie).toBe(false);
      expect(await db.session.count({ where: { userId: account.id } })).toBe(0);

      // Enabled again: nothing from the disabled spell signs it in.
      const enabled = await asAccount(owner, () => setUserDisabled({ userId: account.id, currentPassword: ACTOR_PASSWORD }, false));
      expect(enabled.ok).toBe(true);
      expect(await liveSessions(account.id)).toBe(0);
    });

    it("still signs in and records the time when nothing changed meanwhile", async () => {
      const account = await createCustomer("plain");
      const { result, hasCookie } = await signIn(account.email, PASSWORD);
      expect(result.ok).toBe(true);
      expect(hasCookie).toBe(true);
      expect(await liveSessions(account.id)).toBe(1);
      expect((await db.user.findUniqueOrThrow({ where: { id: account.id }, select: { lastLoginAt: true } })).lastLoginAt).not.toBeNull();
    });
  });

  describe("choosing a password in the settings", () => {
    const ADMIN_SET = `admin-set-${run}-password`;
    const CHOSEN = `chosen-${run}-password`;

    async function createSupport(): Promise<StaffFixture> {
      const staff = await createStaff("role-support");
      await db.user.update({ where: { id: staff.id }, data: { passwordHash } });
      return staff;
    }

    const stateOf = (userId: string) =>
      db.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true, passwordChangeRequired: true } });

    it("leaves an admin's reset standing when it lands after the current password was checked", async () => {
      const staff = await createSupport();
      hooks.afterVerify = async () => {
        const reset = await asAccount(owner, () =>
          resetUserPassword({ userId: staff.id, passwordMode: "type", password: ADMIN_SET, currentPassword: ACTOR_PASSWORD }),
        );
        expect(reset.ok).toBe(true);
      };
      const changed = await asAccount(staff, () => changePassword(staff, { currentPassword: PASSWORD, newPassword: CHOSEN }));
      expect(changed).toEqual(fail("CONFLICT", PASSWORD_CHANGED_ELSEWHERE_MESSAGE));

      const after = await stateOf(staff.id);
      expect(await verifyPassword(ADMIN_SET, after.passwordHash)).toBe(true);
      expect(await verifyPassword(CHOSEN, after.passwordHash)).toBe(false);
      expect(after.passwordChangeRequired).toBe(true);
      expect(await db.session.count({ where: { userId: staff.id } })).toBe(0);
      expect(await db.accessEvent.count({ where: { targetId: staff.id, action: "account.password_changed" } })).toBe(0);
    });

    it("changes nothing for an account disabled after the current password was checked", async () => {
      const account = await createCustomer("settings-disable");
      hooks.afterVerify = async () => {
        const disabled = await asAccount(owner, () => setUserDisabled({ userId: account.id, currentPassword: ACTOR_PASSWORD }, true));
        expect(disabled.ok).toBe(true);
      };
      const holder = await db.user.findUniqueOrThrow({ where: { id: account.id }, select: SESSION_USER_SELECT });
      const changed = await asAccount(account, () => changePassword(holder, { currentPassword: PASSWORD, newPassword: CHOSEN }));
      expect(changed).toEqual(fail("CONFLICT", PASSWORD_CHANGED_ELSEWHERE_MESSAGE));
      expect((await stateOf(account.id)).passwordHash).toBe(passwordHash);
      expect(await db.session.count({ where: { userId: account.id } })).toBe(0);
    });
  });

  describe("signing the other devices out", () => {
    // signOutOtherDevices checks no password, so the bcrypt hook has no window here: the admin's write
    // lands where the action looks for this browser's session, or before the action runs at all.
    const holderOf = (userId: string) => db.user.findUniqueOrThrow({ where: { id: userId }, select: SESSION_USER_SELECT });

    /** This browser, signed in to `userId`, and a second device with a session of its own. */
    async function signedInTwice(userId: string) {
      const jar = new CookieJar();
      const token = await startSession(userId);
      jar.set(COOKIE_NAMES.session, token);
      await startSession(userId);
      return { jar, token };
    }

    /** Run `meanwhile` right after the action found this browser's session (destroyAllSessions). */
    function onceTheSessionIsFound(meanwhile: () => Promise<void>) {
      const findSession = db.session.findUnique.bind(db.session) as (...args: unknown[]) => Promise<unknown>;
      return vi.spyOn(db.session, "findUnique").mockImplementationOnce((async (...args: unknown[]) => {
        const found = await findSession(...args);
        await meanwhile();
        return found;
      }) as never);
    }

    it("gives no fresh session when an admin sets a new password once this browser's session is found", async () => {
      const account = await createCustomer("others-reset");
      const holder = await holderOf(account.id);
      const { jar } = await signedInTwice(account.id);
      const spy = onceTheSessionIsFound(async () => {
        const reset = await asAccount(owner, () =>
          resetUserPassword({ userId: account.id, passwordMode: "generate", password: null, currentPassword: ACTOR_PASSWORD }),
        );
        expect(reset.ok).toBe(true);
      });
      try {
        const result = await runInRequest(jar, () => signOutOtherDevices(holder));
        expect(result).toEqual(fail("CONFLICT", PASSWORD_CHANGED_ELSEWHERE_MESSAGE));
      } finally {
        spy.mockRestore();
      }
      expect(jar.has(COOKIE_NAMES.session)).toBe(false);
      expect(await db.session.count({ where: { userId: account.id } })).toBe(0);
      expect((await db.user.findUniqueOrThrow({ where: { id: account.id }, select: { passwordHash: true } })).passwordHash).not.toBe(
        passwordHash,
      );
    });

    // The action read this browser's session, then the admin's write landed before the account is read
    // here: the password read is already the admin's, and only the ended session tells.
    it("gives no fresh session when an admin set a new password after the action read the session", async () => {
      const account = await createCustomer("others-stale");
      const holder = await holderOf(account.id);
      const { jar } = await signedInTwice(account.id);
      const reset = await asAccount(owner, () =>
        resetUserPassword({ userId: account.id, passwordMode: "generate", password: null, currentPassword: ACTOR_PASSWORD }),
      );
      expect(reset.ok).toBe(true);

      const result = await runInRequest(jar, () => signOutOtherDevices(holder));
      expect(result).toEqual(fail("CONFLICT", PASSWORD_CHANGED_ELSEWHERE_MESSAGE));
      expect(await db.session.count({ where: { userId: account.id } })).toBe(0);
    });

    it("gives no fresh session to an account disabled after the action read the session", async () => {
      const account = await createCustomer("others-disable");
      const holder = await holderOf(account.id);
      const { jar } = await signedInTwice(account.id);
      const disabled = await asAccount(owner, () => setUserDisabled({ userId: account.id, currentPassword: ACTOR_PASSWORD }, true));
      expect(disabled.ok).toBe(true);

      const result = await runInRequest(jar, () => signOutOtherDevices(holder));
      expect(result).toEqual(fail("CONFLICT", PASSWORD_CHANGED_ELSEWHERE_MESSAGE));
      expect(await db.session.count({ where: { userId: account.id } })).toBe(0);
    });

    it("still ends the other sessions and keeps this browser signed in when nothing changed", async () => {
      const account = await createCustomer("others-plain");
      const holder = await holderOf(account.id);
      const { jar, token } = await signedInTwice(account.id);

      const result = await runInRequest(jar, () => signOutOtherDevices(holder));
      expect(result.ok).toBe(true);
      expect(jar.has(COOKIE_NAMES.session)).toBe(true);
      expect(jar.get(COOKIE_NAMES.session)?.value).not.toBe(token);
      expect(await liveSessions(account.id)).toBe(1);
      // Not a sign-in: the last sign-in the account shows stays as it was.
      expect((await db.user.findUniqueOrThrow({ where: { id: account.id }, select: { lastLoginAt: true } })).lastLoginAt).toBeNull();
    });
  });

  describe("enabling an account", () => {
    // A session or a reset link stored while the account was disabled: what a sign-in or a reset
    // request that raced the disable would have left. Both are refused while it stays disabled.
    it("ends whatever was stored while the account was disabled", async () => {
      const account = await createCustomer("dormant");
      const disabled = await asAccount(owner, () => setUserDisabled({ userId: account.id, currentPassword: ACTOR_PASSWORD }, true));
      expect(disabled.ok).toBe(true);
      await startSession(account.id);
      await db.passwordResetToken.create({
        data: { tokenHash: hashToken(generateToken()), userId: account.id, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
      });

      const enabled = await asAccount(owner, () => setUserDisabled({ userId: account.id, currentPassword: ACTOR_PASSWORD }, false));
      expect(enabled).toMatchObject({ ok: true, data: { sessionsEnded: 1 } });
      expect(await db.session.count({ where: { userId: account.id } })).toBe(0);
      expect(await db.passwordResetToken.count({ where: { userId: account.id } })).toBe(0);
    });
  });
});
