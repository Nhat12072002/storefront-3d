import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { sendEmail, afterTasks } = vi.hoisted(() => ({
  sendEmail: vi.fn<(message: { to: string; subject: string }) => Promise<void>>(async () => {}),
  afterTasks: [] as Array<() => unknown>,
}));

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  // The reset email goes out after the response: the work is kept so a test can run it, or not.
  after: (task: () => unknown) => {
    afterTasks.push(task);
  },
}));
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sendEmail,
}));

import { randomBytes } from "node:crypto";

import { signInAction } from "@/actions/auth";
import { getCurrentStaff, requireStaff } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { SESSION_USER_SELECT } from "@/lib/auth/session-user";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import { RESET_LINK_INVALID_MESSAGE } from "@/lib/validation/account";
import {
  INVALID_CREDENTIALS_MESSAGE,
  changePassword,
  getAccountProfile,
  getAccountSecurity,
  isPasswordResetLinkUsable,
  requestPasswordReset,
  resetPassword,
  resetRequestedMessage,
  signInWithPassword,
} from "@/server/account";
import type { SessionUser } from "@/types/account";
import { IDLE_FORM_STATE, fail, ok } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { CookieJar, runInRequest } from "./support/request-context";
import { asAccount, createStaff, destroyStaff } from "./support/staff";

/**
 * The account flows against account state (spec 6.5, 6.6, 5.10): a disabled account cannot sign in,
 * ask for a reset link or use one, and none of those answers tells it apart from an unknown address;
 * a password the holder chooses (settings or reset link) clears the "set by staff" flag and the
 * account's reset links, and is recorded for staff only; the flag reaches its holder's settings and
 * nobody else. Every account is made for this run (its email domain carries the run id). Audit rows
 * can never be deleted, so assertions read only rows about this run's accounts.
 */

const HOUR_MS = 60 * 60 * 1000;

function redirectTo(url: string) {
  const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { digest: expect.stringMatching(new RegExp(`^NEXT_REDIRECT;[a-z]+;${escaped};`)) };
}

describe.skipIf(!hasSeededDatabase)("account access", () => {
  const run = randomBytes(3).toString("hex");
  const domain = `itest-account-access-${run}.example`;
  const password = `current-password-${run}`;
  const newPassword = `chosen-password-${run}`;
  let passwordHash = "";
  let counter = 0;

  const inRequest = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);

  async function createAccount(label: string, state: { disabled?: boolean; passwordDue?: boolean } = {}): Promise<SessionUser> {
    counter += 1;
    return db.user.create({
      data: {
        email: `${label}-${counter}@${domain}`,
        passwordHash,
        firstName: "Account",
        lastName: `${label}-${run}`,
        disabledAt: state.disabled ? new Date() : null,
        passwordChangeRequired: state.passwordDue ?? false,
      },
      select: SESSION_USER_SELECT,
    });
  }

  /** A staff member with a password due, signing in with the run's password. */
  async function createStaffWithPasswordDue(): Promise<SessionUser> {
    const staff = await createStaff("role-support", { mustChangePassword: true });
    await db.user.update({ where: { id: staff.id }, data: { passwordHash } });
    return staff;
  }

  /** A reset link of `userId`, as a reset request makes one. Returns the link's token. */
  async function createResetLink(userId: string): Promise<string> {
    const token = generateToken();
    await db.passwordResetToken.create({ data: { tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + HOUR_MS) } });
    return token;
  }

  const stateOf = (userId: string) =>
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true, passwordChangeRequired: true, lastLoginAt: true },
    });
  const resetLinkCount = (userId: string) => db.passwordResetToken.count({ where: { userId } });
  const sessionCount = (userId: string) => db.session.count({ where: { userId } });
  const passwordEvents = (userId: string) =>
    db.accessEvent.findMany({ where: { targetId: userId, action: "account.password_changed" } });

  async function runAfterTasks(): Promise<void> {
    for (const task of afterTasks.splice(0)) await task();
  }

  beforeAll(async () => {
    passwordHash = await hashPassword(password);
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
  });

  beforeEach(() => {
    afterTasks.length = 0;
    sendEmail.mockClear();
  });

  describe("a disabled account", () => {
    it("gets the answer of a wrong password at sign-in, with no session and no sign-in time", async () => {
      const account = await createAccount("sign-in", { disabled: true });
      const jar = new CookieJar();

      const result = await runInRequest(jar, () => signInWithPassword({ email: account.email, password }));

      expect(result).toEqual(fail("UNAUTHENTICATED", INVALID_CREDENTIALS_MESSAGE));
      expect(await inRequest(() => signInWithPassword({ email: account.email, password: `wrong-${password}` }))).toEqual(result);
      expect(await inRequest(() => signInWithPassword({ email: `nobody-${run}@${domain}`, password }))).toEqual(result);
      expect(jar.has(COOKIE_NAMES.session)).toBe(false);
      expect(await sessionCount(account.id)).toBe(0);
      expect((await stateOf(account.id)).lastLoginAt).toBeNull();

      // The password was right all along: enabled again, the same sign-in goes through.
      await db.user.update({ where: { id: account.id }, data: { disabledAt: null } });
      const enabled = await runInRequest(jar, () => signInWithPassword({ email: account.email, password }));
      expect(enabled).toMatchObject({ ok: true, data: { id: account.id } });
      expect(jar.has(COOKIE_NAMES.session)).toBe(true);
      expect(await sessionCount(account.id)).toBe(1);
      expect((await stateOf(account.id)).lastLoginAt).not.toBeNull();
    });

    it("gets the common answer to a reset request, and no link and no email", async () => {
      const disabled = await createAccount("reset-request", { disabled: true });
      const active = await createAccount("reset-request");
      const unknown = `nobody-${run}@${domain}`;

      expect(await inRequest(() => requestPasswordReset(disabled.email))).toEqual(ok(undefined, resetRequestedMessage(disabled.email)));
      expect(await inRequest(() => requestPasswordReset(unknown))).toEqual(ok(undefined, resetRequestedMessage(unknown)));
      await runAfterTasks();
      expect(await resetLinkCount(disabled.id)).toBe(0);
      expect(sendEmail).not.toHaveBeenCalled();

      // The same request for an active account makes a link and sends it.
      expect(await inRequest(() => requestPasswordReset(active.email))).toEqual(ok(undefined, resetRequestedMessage(active.email)));
      await runAfterTasks();
      expect(await resetLinkCount(active.id)).toBe(1);
      expect(sendEmail).toHaveBeenCalledTimes(1);
      expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: active.email }));
    });

    it("cannot use a reset link it was sent before it was disabled", async () => {
      const account = await createAccount("reset-link");
      const token = await createResetLink(account.id);
      expect(await inRequest(() => isPasswordResetLinkUsable(token))).toBe(true);

      // Disabling deletes the links as well; this one is left in place to test the account filter.
      await db.user.update({ where: { id: account.id }, data: { disabledAt: new Date() } });

      expect(await inRequest(() => isPasswordResetLinkUsable(token))).toBe(false);
      expect(await inRequest(() => resetPassword({ token, password: newPassword }))).toEqual(
        fail("NOT_FOUND", RESET_LINK_INVALID_MESSAGE),
      );
      expect((await stateOf(account.id)).passwordHash).toBe(passwordHash);
      expect(await db.passwordResetToken.findMany({ where: { userId: account.id }, select: { usedAt: true } })).toEqual([
        { usedAt: null },
      ]);
    });
  });

  describe("a password the holder chooses", () => {
    it("clears the flag and every reset link when a customer changes it in the settings, with no audit row", async () => {
      const customer = await createAccount("change", { passwordDue: true });
      await createResetLink(customer.id);
      await createResetLink(customer.id);

      const result = await asAccount(customer, () => changePassword(customer, { currentPassword: password, newPassword }));

      expect(result).toMatchObject({ ok: true });
      const state = await stateOf(customer.id);
      expect(state.passwordChangeRequired).toBe(false);
      expect(await verifyPassword(newPassword, state.passwordHash)).toBe(true);
      expect(await resetLinkCount(customer.id)).toBe(0);
      // Every other device is signed out; this browser keeps a fresh session.
      expect(await sessionCount(customer.id)).toBe(1);
      expect(await db.accessEvent.count({ where: { targetId: customer.id } })).toBe(0);
    });

    it("keeps the flag, the links and the password after a wrong current password", async () => {
      const customer = await createAccount("wrong", { passwordDue: true });
      await createResetLink(customer.id);

      const result = await asAccount(customer, () =>
        changePassword(customer, { currentPassword: `wrong-${password}`, newPassword }),
      );

      expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
      expect(await stateOf(customer.id)).toMatchObject({ passwordHash, passwordChangeRequired: true });
      expect(await resetLinkCount(customer.id)).toBe(1);
      expect(await passwordEvents(customer.id)).toHaveLength(0);
    });

    it("records a staff member's own change, with nothing secret, and opens the admin again", async () => {
      const staff = await createStaffWithPasswordDue();
      await createResetLink(staff.id);
      await expect(asAccount(staff, () => requireStaff())).rejects.toMatchObject(
        redirectTo("/account/settings?password=required"),
      );

      const result = await asAccount(staff, () => changePassword(staff, { currentPassword: password, newPassword }));

      expect(result).toMatchObject({ ok: true });
      const state = await stateOf(staff.id);
      expect(state.passwordChangeRequired).toBe(false);
      expect(await resetLinkCount(staff.id)).toBe(0);
      const events = await passwordEvents(staff.id);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        outcome: "done",
        actorId: staff.id,
        actorName: `${staff.firstName} ${staff.lastName}`,
        actorEmail: staff.email,
        actorRole: "Support",
        targetType: "user",
        targetName: `${staff.firstName} ${staff.lastName}`,
        targetEmail: staff.email,
        ipAddress: expect.any(String),
        details: { via: "settings" },
      });
      const stored = JSON.stringify(events[0]);
      expect(stored).not.toContain(password);
      expect(stored).not.toContain(newPassword);
      expect(stored).not.toContain(state.passwordHash);

      expect((await asAccount(staff, getCurrentStaff))?.access.mustChangePassword).toBe(false);
      await expect(asAccount(staff, () => requireStaff())).resolves.toMatchObject({ user: { id: staff.id } });
    });

    it("clears the flag through a reset link too, and records it for staff only", async () => {
      const staff = await createStaffWithPasswordDue();
      const customer = await createAccount("link", { passwordDue: true });
      const staffToken = await createResetLink(staff.id);
      const customerToken = await createResetLink(customer.id);
      const signedIn = await asAccount(staff, getCurrentStaff);
      expect(signedIn?.access.mustChangePassword).toBe(true);

      expect(await inRequest(() => resetPassword({ token: staffToken, password: newPassword }))).toMatchObject({ ok: true });
      expect(await inRequest(() => resetPassword({ token: customerToken, password: newPassword }))).toMatchObject({ ok: true });

      expect((await stateOf(staff.id)).passwordChangeRequired).toBe(false);
      expect((await stateOf(customer.id)).passwordChangeRequired).toBe(false);
      // Every session of the account ends with a reset.
      expect(await sessionCount(staff.id)).toBe(0);
      const events = await passwordEvents(staff.id);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ actorId: staff.id, actorRole: "Support", details: { via: "reset_link" } });
      expect(await db.accessEvent.count({ where: { targetId: customer.id } })).toBe(0);
    });
  });

  describe("signing in with a password someone else set", () => {
    function signInForm(email: string, next: string): FormData {
      const form = new FormData();
      form.set("email", email);
      form.set("password", password);
      form.set("next", next);
      return form;
    }

    // An admin page rendered by the action would redirect again inside the same response, and the
    // browser would keep /admin in the address bar over the settings page.
    it("sends a staff member heading for the admin straight to choosing a new password", async () => {
      const staff = await createStaffWithPasswordDue();
      await expect(
        runInRequest(new CookieJar(), () => signInAction(IDLE_FORM_STATE, signInForm(staff.email, "/admin/orders?status=PAID"))),
      ).rejects.toMatchObject(redirectTo("/account/settings?password=required"));
    });

    it("keeps any other destination, and the admin for an account whose password is its own", async () => {
      const staff = await createStaffWithPasswordDue();
      await expect(
        runInRequest(new CookieJar(), () => signInAction(IDLE_FORM_STATE, signInForm(staff.email, "/cart"))),
      ).rejects.toMatchObject(redirectTo("/cart"));

      const ownPassword = await createStaff("role-support");
      await db.user.update({ where: { id: ownPassword.id }, data: { passwordHash } });
      await expect(
        runInRequest(new CookieJar(), () => signInAction(IDLE_FORM_STATE, signInForm(ownPassword.email, "/admin"))),
      ).rejects.toMatchObject(redirectTo("/admin"));
    });
  });

  describe("the settings' security facts", () => {
    it("give each account its own password flag, and keep it out of the profile", async () => {
      const due = await createAccount("flag", { passwordDue: true });
      const chosen = await createAccount("no-flag");
      const staff = await createStaffWithPasswordDue();

      expect(await asAccount(due, getAccountSecurity)).toMatchObject({ passwordChangeRequired: true, activeSessionCount: 1 });
      expect(await asAccount(chosen, getAccountSecurity)).toMatchObject({ passwordChangeRequired: false });
      // The account pages stay open to staff with a password due: that is where they change it.
      expect(await asAccount(staff, getAccountSecurity)).toMatchObject({ passwordChangeRequired: true });

      const profile = await asAccount(due, () => getAccountProfile());
      expect(profile.id).toBe(due.id);
      expect(profile).not.toHaveProperty("passwordChangeRequired");
      expect(profile).not.toHaveProperty("disabledAt");
    });

    it("send a signed-out visitor to sign in", async () => {
      await expect(asAccount(null, getAccountSecurity)).rejects.toMatchObject(
        redirectTo("/account/sign-in?next=%2Faccount%2Fsettings"),
      );
    });
  });
});
