import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import { signOutCustomerEverywhereAction } from "@/actions/admin/customers";
import { CustomerSheet } from "@/components/admin/customers/customer-sheet";
import { routes } from "@/config/routes";
import { OrderStatus, ReviewStatus } from "@/generated/prisma/enums";
import { createSession, getCurrentUser } from "@/lib/auth";
import { sessionUserTag } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { CUSTOMER_LIST } from "@/lib/validation/admin/customers";
import {
  getAdminCustomer,
  listAdminCustomers,
  SIGN_OUT_SELF_MESSAGE,
  signOutCustomerEverywhere,
} from "@/server/admin";
import { findStaffAccountHref } from "@/server/admin/customers";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { describeGuardRows } from "./support/guard-rows";
import { CookieJar, NOT_FOUND_DIGEST, runInRequest } from "./support/request-context";
import { destroyStaff, expectNotFoundDigest, grantOwner } from "./support/staff";

/**
 * The admin's customers: the list (search, filters and sorts over figures aggregated in the database),
 * the customer sheet, and signing a customer out everywhere. Staff accounts are never customers here:
 * the list leaves them out, the sheet answers not found (or sends someone with users.view to the
 * account's page under Users), and signing one out is refused. Then who may do what: every action,
 * service and read needs its key (customers.view to look, customers.manage to sign out).
 *
 * Every account is made for this run (its email domain and last name carry the run id) and every list
 * query searches for the run id, so the seeded accounts neither show up in the results nor change.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const SUPPORT_ROLE_ID = "role-support";
/** Well-formed, but no row has it. */
const UNKNOWN_ID = "cpeopleunknownuser00000000";
const MALFORMED_ID = "../../etc/passwd";
const ADDRESS = {
  firstName: "Test",
  lastName: "Customer",
  line1: "Vesterbrogade 10",
  city: "Copenhagen",
  postalCode: "1620",
  country: "DK",
};

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * DAY_MS);
}

describe.skipIf(!hasSeededDatabase)("admin customers", () => {
  const run = randomBytes(3).toString("hex");
  const domain = `itest-people-${run}.example`;
  const adminJar = new CookieJar();
  const bigJars = [new CookieJar(), new CookieJar()];
  const stafferJar = new CookieJar();
  /** admin: an Owner. staffer: Support, a staff role below it. The rest are customers. */
  const users = { admin: "", staffer: "", gate: "", big: "", small: "", none: "" };
  let productId = "";

  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  /** Only this run's accounts: their emails all carry the run id. */
  const list = (params: Record<string, string> = {}) =>
    asAdmin(() => listAdminCustomers(CUSTOMER_LIST.parse({ q: run, ...params })));
  const names = async (params: Record<string, string> = {}) => (await list(params)).items.map((row) => row.lastName);
  const sheet = (userId: string) => CustomerSheet({ params: Promise.resolve({ userId }) });

  async function createUser(label: string, firstName: string, createdAt: Date, extra: { optIn?: boolean } = {}) {
    const user = await db.user.create({
      data: {
        email: `${label}@${domain}`,
        passwordHash: "not-a-real-hash",
        firstName,
        lastName: `${label}-${run}`,
        marketingOptIn: extra.optIn ?? false,
        createdAt,
      },
      select: { id: true },
    });
    return user.id;
  }

  async function createOrder(userId: string, label: string, status: OrderStatus, grandTotal: number, placedAt: Date) {
    await db.order.create({
      data: {
        number: `IT-${run}-${label}`.toUpperCase(),
        userId,
        email: `order-${label}@${domain}`,
        status,
        subtotal: grandTotal,
        shippingTotal: 0,
        taxTotal: 0,
        grandTotal,
        shippingMethodName: "Ground",
        shippingAddress: ADDRESS,
        billingAddress: ADDRESS,
        placedAt,
      },
    });
  }

  beforeAll(async () => {
    users.none = await createUser("none", "Nell", daysAgo(30), { optIn: true });
    users.small = await createUser("small", "Sam", daysAgo(20));
    users.big = await createUser("big", "Bea", daysAgo(10));
    users.admin = await createUser("admin", "Ada", daysAgo(5));
    await grantOwner(users.admin);
    users.gate = await createUser("gate", "Gus", daysAgo(4));
    // Staff below Owner, ordering like a customer would: still never a customer here.
    users.staffer = await createUser("staffer", "Stig", daysAgo(3), { optIn: true });
    await db.staffMember.create({ data: { userId: users.staffer, roleId: SUPPORT_ROLE_ID } });

    // Bea: delivered and paid count as spend; the cancelled one is her latest order but adds nothing.
    await createOrder(users.big, "big-delivered", OrderStatus.DELIVERED, 50_000, daysAgo(10));
    await createOrder(users.big, "big-paid", OrderStatus.PAID, 20_000, daysAgo(5));
    await createOrder(users.big, "big-cancelled", OrderStatus.CANCELLED, 90_000, daysAgo(2));
    // Sam: one unpaid order.
    await createOrder(users.small, "small-pending", OrderStatus.PENDING, 10_000, daysAgo(1));
    // Stig: a paid order, which no customer figure may count.
    await createOrder(users.staffer, "staffer-paid", OrderStatus.PAID, 30_000, daysAgo(3));

    await db.address.create({
      data: { userId: users.big, label: "Studio", ...ADDRESS, firstName: "Bea", isDefaultShipping: true },
    });
    const product = await db.product.findFirstOrThrow({ select: { id: true } });
    productId = product.id;
    await db.review.create({
      data: {
        productId,
        userId: users.big,
        authorName: "Bea",
        rating: 4,
        title: `Review ${run}`,
        body: "Written by an integration test.",
        status: ReviewStatus.PENDING,
      },
    });

    await runInRequest(adminJar, () => createSession(users.admin));
    await runInRequest(stafferJar, () => createSession(users.staffer));
    for (const jar of bigJars) await runInRequest(jar, () => createSession(users.big));
    // Signed in somewhere: the targets of the guard rows' sign-outs.
    for (const userId of [users.none, users.small]) {
      await db.session.create({
        data: { tokenHash: `live-${userId}`, userId, expiresAt: new Date(Date.now() + DAY_MS), lastSeenAt: new Date() },
      });
    }
    // An expired session: not a signed-in device, so the sheet leaves it out.
    await db.session.create({
      data: { tokenHash: `expired-${run}`, userId: users.big, expiresAt: daysAgo(1), lastSeenAt: daysAgo(31) },
    });
  });

  afterAll(async () => {
    await db.review.deleteMany({ where: { userId: { in: Object.values(users) } } });
    await db.order.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    // Sessions, addresses and staff memberships go with their users.
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await destroyStaff();
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  describe("the list", () => {
    it("finds the run's customers, newest first, with their orders aggregated, and never staff", async () => {
      const result = await list();
      expect(result.total).toBe(4);
      expect(result.items.map((row) => row.id)).toEqual([users.gate, users.big, users.small, users.none]);
      expect(result.items.every((row) => row.role === "CUSTOMER")).toBe(true);

      const byId = new Map(result.items.map((row) => [row.id, row]));
      // Spend counts the delivered and the paid order, not the cancelled one; the pending one adds nothing.
      expect(byId.get(users.big)).toMatchObject({ orderCount: 3, totalSpent: 70_000 });
      expect(byId.get(users.small)).toMatchObject({ orderCount: 1, totalSpent: 0 });
      expect(byId.get(users.none)).toMatchObject({ orderCount: 0, totalSpent: 0, lastOrderAt: null });
    });

    it("leaves staff out whatever the search, filter or role looking", async () => {
      // Searched by their own names and emails: nothing.
      expect((await list({ q: `staffer-${run}` })).total).toBe(0);
      expect((await list({ q: `admin@${domain}` })).total).toBe(0);
      // Stig opted in and has a paid order: the filters that would find him find customers only.
      expect(await names({ newsletter: "yes" })).toEqual([`none-${run}`]);
      expect(await names({ ordered: "yes" })).toEqual([`big-${run}`, `small-${run}`]);
      // Support may open customers: it sees the same list, without the Owner or itself.
      const asSupport = await runInRequest(stafferJar, () => listAdminCustomers(CUSTOMER_LIST.parse({ q: run })));
      expect(asSupport.items.map((row) => row.id)).toEqual([users.gate, users.big, users.small, users.none]);
    });

    it("dates the last order by the latest one placed, cancelled or not", async () => {
      const big = (await list()).items.find((row) => row.id === users.big);
      const cancelled = await db.order.findUniqueOrThrow({
        where: { number: `IT-${run}-big-cancelled`.toUpperCase() },
        select: { placedAt: true },
      });
      expect(big?.lastOrderAt).toBe(cancelled.placedAt.toISOString());
    });

    it("searches names and emails, case aside, and treats % and _ as text", async () => {
      expect(await names({ q: `bea big-${run}` })).toEqual([`big-${run}`]);
      expect(await names({ q: `SMALL@${domain}`.toUpperCase() })).toEqual([`small-${run}`]);
      // Unescaped, "%" would stand for any text and match every address of the run.
      const wildcard = await asAdmin(() => listAdminCustomers(CUSTOMER_LIST.parse({ q: `itest%people-${run}` })));
      expect(wildcard.total).toBe(0);
    });

    it("filters by newsletter and whether the account has ordered, and has no role filter", async () => {
      expect(await names({ newsletter: "yes" })).toEqual([`none-${run}`]);
      expect(await names({ ordered: "yes" })).toEqual([`big-${run}`, `small-${run}`]);
      expect(await names({ ordered: "no" })).toEqual([`gate-${run}`, `none-${run}`]);
      expect(await names({ ordered: "no", newsletter: "yes" })).toEqual([`none-${run}`]);
      // The 0.3 role filter, from an old link: no filter at all, and no staff either.
      expect((await list({ role: "ADMIN" })).total).toBe(4);
      expect(CUSTOMER_LIST.parse({ role: "ADMIN" }).filters).toEqual({});
    });

    it("sorts by orders, spend and last order, never-ordered accounts last", async () => {
      expect(await names({ sort: "orders" })).toEqual([`big-${run}`, `small-${run}`, `gate-${run}`, `none-${run}`]);
      expect(await names({ sort: "spend" })).toEqual([`big-${run}`, `gate-${run}`, `small-${run}`, `none-${run}`]);
      expect(await names({ sort: "lastOrder" })).toEqual([`small-${run}`, `big-${run}`, `gate-${run}`, `none-${run}`]);
      expect(await names({ sort: "lastOrder", dir: "asc" })).toEqual([
        `big-${run}`,
        `small-${run}`,
        `gate-${run}`,
        `none-${run}`,
      ]);
      expect(await names({ sort: "joined", dir: "asc" })).toEqual([`none-${run}`, `small-${run}`, `big-${run}`, `gate-${run}`]);
    });
  });

  describe("the sheet", () => {
    it("reads the profile, the figures and the latest records", async () => {
      const customer = await asAdmin(() => getAdminCustomer(users.big));
      expect(customer?.profile).toMatchObject({ id: users.big, email: `big@${domain}`, firstName: "Bea" });
      expect(customer?.profile).not.toHaveProperty("role");
      // Spend counts the delivered and the paid order; the average is over those two.
      expect(customer?.figures).toMatchObject({ orderCount: 3, paidOrderCount: 2, totalSpent: 70_000, averageOrder: 35_000 });
      expect(customer?.orders.total).toBe(3);
      expect(customer?.orders.items.map((order) => order.status)).toEqual([
        OrderStatus.CANCELLED,
        OrderStatus.PAID,
        OrderStatus.DELIVERED,
      ]);
      expect(customer?.addresses).toEqual([expect.objectContaining({ label: "Studio", isDefaultShipping: true })]);
      expect(customer?.reviews).toMatchObject({ total: 1, items: [{ title: `Review ${run}`, status: ReviewStatus.PENDING }] });
      expect(customer?.reviews.items[0]?.product.id).toBe(productId);
      // Two signed-in devices; the expired session is not one.
      expect(customer?.sessions.total).toBe(2);
      expect(customer?.sessions.items).toHaveLength(2);
      expect(customer?.sessions.items[0]).not.toHaveProperty("tokenHash");
    });

    it("has no average before a paid order, and nothing for an unknown account", async () => {
      const small = await asAdmin(() => getAdminCustomer(users.small));
      expect(small?.figures).toMatchObject({ orderCount: 1, paidOrderCount: 0, totalSpent: 0, averageOrder: null });
      expect(await asAdmin(() => getAdminCustomer(UNKNOWN_ID))).toBeNull();
    });

    it("has nothing for a staff account, whoever looks", async () => {
      expect(await asAdmin(() => getAdminCustomer(users.staffer))).toBeNull();
      expect(await asAdmin(() => getAdminCustomer(users.admin))).toBeNull();
      expect(await runInRequest(stafferJar, () => getAdminCustomer(users.admin))).toBeNull();
    });

    it("sends someone who may open accounts under Users from a staff id to that account's page", async () => {
      expect(await asAdmin(() => findStaffAccountHref(users.staffer))).toBe(routes.adminUser(users.staffer));
      await expect(asAdmin(() => sheet(users.staffer))).rejects.toMatchObject({
        digest: expect.stringContaining(`;${routes.adminUser(users.staffer)};`),
      });
      // A customer's id and an unknown one go nowhere: the sheet is the customer's, or not found.
      expect(await asAdmin(() => findStaffAccountHref(users.big))).toBeNull();
      await expectNotFoundDigest(asAdmin(() => sheet(UNKNOWN_ID)));
    });

    it("answers not found for a staff id to a role without users.view, telling it nothing more", async () => {
      // Support may open customers, not accounts under Users.
      expect(await runInRequest(stafferJar, () => findStaffAccountHref(users.admin))).toBeNull();
      await expect(runInRequest(stafferJar, () => sheet(users.admin))).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
    });
  });

  describe("signing out everywhere", () => {
    it("refuses the actor's own account, an unknown one and a malformed id", async () => {
      const self = await asAdmin(() => signOutCustomerEverywhereAction(users.admin));
      expect(self).toMatchObject({ ok: false, error: { code: "FORBIDDEN", message: SIGN_OUT_SELF_MESSAGE } });
      expect(await asAdmin(() => getCurrentUser())).toMatchObject({ id: users.admin });

      const unknown = await asAdmin(() => signOutCustomerEverywhereAction(UNKNOWN_ID));
      expect(unknown).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      const malformed = await asAdmin(() => signOutCustomerEverywhereAction(MALFORMED_ID));
      expect(malformed).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
      expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
    });

    it("answers not found for a staff account and leaves its sessions and the audit trail alone", async () => {
      const sessionsBefore = await db.session.count({ where: { userId: users.staffer } });
      expect(sessionsBefore).toBeGreaterThan(0);

      const result = await asAdmin(() => signOutCustomerEverywhereAction(users.staffer));
      expect(result).toEqual({ ok: false, error: { code: "NOT_FOUND", message: "This customer no longer exists." } });
      expect(await db.session.count({ where: { userId: users.staffer } })).toBe(sessionsBefore);
      expect(await db.accessEvent.count({ where: { targetId: users.staffer } })).toBe(0);
      expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
    });

    it("ends every session of the customer, records it, and expires their session read", async () => {
      expect(await runInRequest(bigJars[0], () => getCurrentUser())).toMatchObject({ id: users.big });

      const result = await asAdmin(() => signOutCustomerEverywhereAction(users.big));
      expect(result).toEqual({ ok: true, data: { signedOut: 2 }, message: `Bea big-${run} is signed out of 2 devices.` });
      expect(await db.session.count({ where: { userId: users.big } })).toBe(0);
      expect(cacheCalls).toContainEqual({ fn: "updateTag", args: [sessionUserTag(users.big)] });
      for (const jar of bigJars) expect(await runInRequest(jar, () => getCurrentUser())).toBeNull();
      // The admin's own session is untouched.
      expect(await asAdmin(() => getCurrentUser())).toMatchObject({ id: users.admin });

      // Ending sessions is an access write: the audit trail has it, with the customer as its target.
      const events = await db.accessEvent.findMany({
        where: { targetId: users.big },
        select: { action: true, outcome: true, actorId: true, actorRole: true, targetType: true, targetEmail: true, details: true },
      });
      expect(events).toEqual([
        {
          action: "user.signed_out",
          outcome: "done",
          actorId: users.admin,
          actorRole: "Owner",
          targetType: "user",
          targetEmail: `big@${domain}`,
          details: { sessionsEnded: 2, via: "customers" },
        },
      ]);

      const again = await asAdmin(() => signOutCustomerEverywhereAction(users.big));
      expect(again).toMatchObject({ ok: true, data: { signedOut: 0 }, message: `Bea big-${run} was not signed in anywhere.` });
    });
  });

  describe("who may see customers and sign them out", () => {
    describeGuardRows(
      [
        {
          name: "signOutCustomerEverywhereAction",
          kind: "action",
          needs: "customers.manage",
          run: () => signOutCustomerEverywhereAction(users.none),
          state: () => db.session.count({ where: { userId: users.none } }),
        },
        {
          name: "signOutCustomerEverywhere",
          kind: "service",
          needs: "customers.manage",
          run: () => signOutCustomerEverywhere(users.small),
          state: () => db.session.count({ where: { userId: users.small } }),
        },
        { name: "listAdminCustomers", kind: "read", needs: "customers.view", run: () => listAdminCustomers(CUSTOMER_LIST.parse({ q: run })) },
        { name: "getAdminCustomer", kind: "read", needs: "customers.view", run: () => getAdminCustomer(users.small) },
        { name: "findStaffAccountHref", kind: "read", needs: "customers.view", run: () => findStaffAccountHref(users.staffer) },
        { name: "CustomerSheet", kind: "read", needs: "customers.view", run: () => sheet(users.small) },
      ],
      () => ({ id: users.gate }),
    );
  });
});
