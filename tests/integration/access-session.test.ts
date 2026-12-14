import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import { refused, refusedForm } from "@/actions/admin/refused";
import { ALL_PERMISSIONS, CHANGE_PASSWORD_FIRST_MESSAGE, OWNER_ROLE_ID, forbiddenMessage } from "@/domain/access";
import {
  authorize,
  authorizeRequest,
  getCurrentStaff,
  getCurrentUser,
  isCurrentUserStaff,
  requireAdmin,
  requirePermission,
  requireStaff,
} from "@/lib/auth";
import {
  readSessionForRender,
  readSessionUserForRequest,
  readStaffSnapshotForRender,
  readStaffSnapshotForRequest,
  sessionUserTag,
  staffRoleTag,
} from "@/lib/auth/session";
import { hashToken } from "@/lib/auth/tokens";
import { COOKIE_NAMES } from "@/lib/cookies";
import { db } from "@/lib/db";
import type { AccessRequirement } from "@/types/access";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { CookieJar, runInRequest } from "./support/request-context";
import {
  asAccount,
  createStaff,
  destroyStaff,
  everythingBut,
  exactly,
  expectForbidden,
  expectNotFoundDigest,
  startSession,
  type StaffFixture,
} from "./support/staff";

/**
 * Staff access read with the session: the render reads (cached, tagged, side-effect free) and the
 * request reads (live, with cleanup and renewal) agree on who is signed in and what they may do, a
 * disabled account is signed out everywhere, and the helpers of src/lib/auth/access.ts refuse each
 * kind of visitor the way their layer must.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function redirectTo(url: string) {
  const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { digest: expect.stringMatching(new RegExp(`^NEXT_REDIRECT;[a-z]+;${escaped};`)) };
}

const SIGN_IN_TO_ADMIN = redirectTo("/account/sign-in?next=%2Fadmin");

describe.skipIf(!hasSeededDatabase)("staff access with the session", () => {
  const run = randomBytes(3).toString("hex");
  let customer: { id: string };
  let support: StaffFixture;
  let owner: StaffFixture;
  let admin: StaffFixture;
  let disabled: StaffFixture;
  let passwordDue: StaffFixture;

  /** One request from a browser holding a fresh session of `userId`. */
  async function withSession<T>(userId: string, work: () => Promise<T>, expiresAt?: Date): Promise<{ jar: CookieJar; result: T }> {
    const jar = new CookieJar();
    jar.set(COOKIE_NAMES.session, await startSession(userId, expiresAt));
    return { jar, result: await runInRequest(jar, work) };
  }

  beforeAll(async () => {
    customer = await db.user.create({
      data: { email: `customer@itest-access-${run}.example`, passwordHash: "not-a-real-hash", firstName: "Cus", lastName: run },
      select: { id: true },
    });
    support = await createStaff("role-support");
    owner = await createStaff(OWNER_ROLE_ID);
    admin = await createStaff("role-admin");
    // Every key and Owner at that: only the account's state can refuse them.
    disabled = await createStaff(OWNER_ROLE_ID, { disabled: true });
    passwordDue = await createStaff(OWNER_ROLE_ID, { mustChangePassword: true });
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: customer.id } });
    await destroyStaff();
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  describe("the reads", () => {
    it("read a customer as signed in, and as no staff", async () => {
      expect((await withSession(customer.id, readSessionForRender)).result).toMatchObject({ user: { id: customer.id }, isStaff: false });
      expect((await withSession(customer.id, readStaffSnapshotForRender)).result).toMatchObject({ access: null });
      expect(await asAccount(customer, getCurrentStaff)).toBeNull();
      expect(await asAccount(customer, isCurrentUserStaff)).toBe(false);
    });

    it("carry the role's effective keys with a staff member's session", async () => {
      const access = { roleId: "role-support", roleName: "Support", isOwner: false, mustChangePassword: false };
      const render = (await withSession(support.id, readStaffSnapshotForRender)).result;
      expect(render?.access).toMatchObject(access);
      expect(render?.access?.permissions).toHaveLength(10);
      expect(await asAccount(support, readStaffSnapshotForRequest)).toEqual(render);
      expect((await withSession(support.id, readSessionForRender)).result?.isStaff).toBe(true);
      expect(await asAccount(support, isCurrentUserStaff)).toBe(true);
      expect((await asAccount(owner, getCurrentStaff))?.access.permissions).toEqual(ALL_PERMISSIONS);
    });

    it("tag themselves with ids only: the user, and for the snapshot the role too", async () => {
      await withSession(support.id, readSessionForRender);
      expect(cacheCalls).toEqual([
        { fn: "cacheLife", args: ["minutes"] },
        { fn: "cacheTag", args: [sessionUserTag(support.id)] },
      ]);
      resetCacheCalls();
      await withSession(support.id, readStaffSnapshotForRender);
      expect(cacheCalls).toEqual([
        { fn: "cacheLife", args: ["seconds"] },
        { fn: "cacheTag", args: [sessionUserTag(support.id), staffRoleTag("role-support")] },
      ]);
      expect(staffRoleTag("role-support")).toBe("staff-role:role-support");
    });

    it("sign a disabled account out on every read, tagging the render reads first", async () => {
      const { jar } = await withSession(disabled.id, async () => {
        expect(await readSessionForRender()).toBeNull();
        expect(await readStaffSnapshotForRender()).toBeNull();
      });
      const tags = cacheCalls.filter((call) => call.fn === "cacheTag").map((call) => call.args);
      expect(tags).toEqual([[sessionUserTag(disabled.id)], [sessionUserTag(disabled.id), staffRoleTag(OWNER_ROLE_ID)]]);
      // Rendering never writes: the session is still there until a request read meets it.
      const token = jar.get(COOKIE_NAMES.session)?.value ?? "";
      expect(await db.session.count({ where: { tokenHash: hashToken(token) } })).toBe(1);

      expect(await runInRequest(jar, readSessionUserForRequest)).toBeNull();
      expect(await db.session.count({ where: { tokenHash: hashToken(token) } })).toBe(0);
      expect(jar.has(COOKIE_NAMES.session)).toBe(false);
    });

    it("agree between the store and the admin, for every kind of account", async () => {
      const expired = new Date(Date.now() - DAY_MS);
      const cases = [[customer.id], [support.id], [owner.id], [disabled.id], [passwordDue.id], [support.id, expired]] as const;
      for (const [userId, expiresAt] of cases) {
        const render = await withSession(userId, () => Promise.all([readSessionForRender(), readStaffSnapshotForRender()]), expiresAt);
        expect(render.result[0]?.user ?? null, userId).toEqual(render.result[1]?.user ?? null);
        expect(render.result[0]?.isStaff ?? false, userId).toBe(Boolean(render.result[1]?.access));
        // Each request read runs on its own browser: the first one deletes a dead session.
        const store = (await withSession(userId, readSessionUserForRequest, expiresAt)).result;
        const staff = (await withSession(userId, readStaffSnapshotForRequest, expiresAt)).result;
        expect(store, userId).toEqual(staff?.user ?? null);
        expect(store, userId).toEqual(render.result[0]?.user ?? null);
      }
    });

    it("see a role edit and a role change on the next request", async () => {
      const shift = await createStaff(["orders.view"]);
      const before = await asAccount(shift, getCurrentStaff);
      expect(before?.access.permissions).toEqual(["orders.view"]);

      await db.staffRole.update({ where: { id: shift.roleId }, data: { name: `Night shift ${run}`, permissions: ["orders.fulfil"] } });
      const edited = await asAccount(shift, getCurrentStaff);
      expect(edited?.access).toMatchObject({ roleName: `Night shift ${run}`, permissions: ["orders.fulfil", "orders.view"] });

      await db.staffMember.delete({ where: { userId: shift.id } });
      expect(await asAccount(shift, getCurrentStaff)).toBeNull();
      expect(await asAccount(shift, getCurrentUser)).toMatchObject({ id: shift.id });
    });

    it("renew a day-old session on a request read, never on a render", async () => {
      const lastSeenAt = new Date(Date.now() - 2 * DAY_MS);
      const token = await startSession(support.id);
      await db.session.update({ where: { tokenHash: hashToken(token) }, data: { lastSeenAt } });
      const jar = new CookieJar();
      jar.set(COOKIE_NAMES.session, token);
      const seen = async () => (await db.session.findUniqueOrThrow({ where: { tokenHash: hashToken(token) } })).lastSeenAt;

      await runInRequest(jar, readStaffSnapshotForRender);
      expect(await seen()).toEqual(lastSeenAt);
      await runInRequest(jar, readStaffSnapshotForRequest);
      expect((await seen()).getTime()).toBeGreaterThan(Date.now() - DAY_MS);
    });
  });

  describe("the helpers", () => {
    it("require staff in a page: sign in, not found, or the password first", async () => {
      await expect(asAccount(null, () => requireStaff())).rejects.toMatchObject(SIGN_IN_TO_ADMIN);
      await expect(asAccount(null, () => requireStaff("/admin/orders"))).rejects.toMatchObject(
        redirectTo("/account/sign-in?next=%2Fadmin%2Forders"),
      );
      await expectNotFoundDigest(asAccount(customer, () => requireStaff()));
      await expect(asAccount(disabled, () => requireStaff())).rejects.toMatchObject(SIGN_IN_TO_ADMIN);
      await expect(asAccount(passwordDue, () => requireStaff())).rejects.toMatchObject(
        redirectTo("/account/settings?password=required"),
      );
      expect(await asAccount(support, () => requireStaff())).toMatchObject({ user: { id: support.id }, access: { roleId: "role-support" } });
    });

    it("require a permission in a page, answering not found without it", async () => {
      await expectNotFoundDigest(asAccount(support, () => requirePermission("products.view")));
      expect((await asAccount(support, () => requirePermission("orders.view"))).user.id).toBe(support.id);
      await expectNotFoundDigest(asAccount(admin, () => requirePermission("owner")));
      expect((await asAccount(owner, () => requirePermission("owner"))).access.isOwner).toBe(true);
    });

    it.each<AccessRequirement>(["coupons.manage", { allOf: ["orders.refund", "orders.cancel"] }, { anyOf: ["users.view", "audit.view"] }])(
      "authorize an action on %j: exactly that passes, everything but it is refused in words",
      async (requirement) => {
        const short = await createStaff(everythingBut(requirement));
        const result = await asAccount(short, () => authorize(requirement));
        expectForbidden(result);
        const staff = await asAccount(short, getCurrentStaff);
        if (!staff) throw new Error("A role short of one key is still staff");
        expect(result).toMatchObject({ error: { message: forbiddenMessage(staff.access, requirement) } });

        const enough = await createStaff(exactly(requirement));
        expect(await asAccount(enough, () => authorize(requirement))).toMatchObject({ ok: true, data: { user: { id: enough.id } } });
      },
    );

    it("authorize nobody else: sign in, not found, or the password first", async () => {
      await expect(asAccount(null, () => authorize("staff"))).rejects.toMatchObject(SIGN_IN_TO_ADMIN);
      await expect(asAccount(disabled, () => authorize("staff"))).rejects.toMatchObject(SIGN_IN_TO_ADMIN);
      await expectNotFoundDigest(asAccount(customer, () => authorize("staff")));
      expect(await asAccount(passwordDue, () => authorize("staff"))).toEqual({
        ok: false,
        error: { code: "FORBIDDEN", message: CHANGE_PASSWORD_FIRST_MESSAGE },
      });
    });

    it("re-render the page on a refusal, as a result or as a form state", async () => {
      const refusal = await asAccount(support, () => authorize("coupons.manage"));
      if (refusal.ok) throw new Error("Support may not manage coupons");
      resetCacheCalls();
      expect(refused(refusal)).toBe(refusal);
      const state = refusedForm(refusal);
      expect(state).toEqual({ status: "error", message: refusal.error.message, fieldErrors: undefined });
      expectForbidden(state);
      expect(cacheCalls).toEqual([
        { fn: "refresh", args: [] },
        { fn: "refresh", args: [] },
      ]);
    });

    it("authorize a route handler's request, or answer null for anyone refused", async () => {
      for (const account of [null, customer, disabled, passwordDue, support]) {
        expect(await asAccount(account, () => authorizeRequest("newsletter.export"))).toBeNull();
      }
      expect((await asAccount(owner, () => authorizeRequest("newsletter.export")))?.user.id).toBe(owner.id);
    });

    // The 0.3 check, narrowed while the admin moves to permissions: a call site not yet moved stays Owner-only.
    it("keep the interim requireAdmin for Owners", async () => {
      expect((await asAccount(owner, requireAdmin)).id).toBe(owner.id);
      await expectNotFoundDigest(asAccount(admin, requireAdmin));
      await expectNotFoundDigest(asAccount(customer, requireAdmin));
      await expect(asAccount(null, requireAdmin)).rejects.toMatchObject(SIGN_IN_TO_ADMIN);
    });
  });
});
