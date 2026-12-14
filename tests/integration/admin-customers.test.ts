import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import { signOutCustomerEverywhereAction } from "@/actions/admin/customers";
import { OrderStatus, ReviewStatus, Role } from "@/generated/prisma/enums";
import { createSession, getCurrentUser } from "@/lib/auth";
import { sessionUserTag } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { CUSTOMER_LIST } from "@/lib/validation/admin/customers";
import { getAdminCustomer, listAdminCustomers, SIGN_OUT_SELF_MESSAGE } from "@/server/admin";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { CookieJar, runInRequest } from "./support/request-context";
import { grantOwner } from "./support/staff";

/**
 * The admin's customers: the list (search, filters and sorts over figures aggregated in the database),
 * the customer sheet, and signing a customer out everywhere. Every account is made for this run (its
 * email domain and last name carry the run id) and every list query searches for the run id, so the
 * seeded accounts neither show up in the results nor change.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";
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
  const customerJar = new CookieJar();
  const bigJars = [new CookieJar(), new CookieJar()];
  const users = { admin: "", gate: "", big: "", small: "", none: "" };
  let productId = "";

  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  const asCustomer = <T>(work: () => Promise<T>) => runInRequest(customerJar, work);
  const signedOut = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);
  /** Only this run's accounts: their emails all carry the run id. */
  const list = (params: Record<string, string> = {}) =>
    asAdmin(() => listAdminCustomers(CUSTOMER_LIST.parse({ q: run, ...params })));
  const names = async (params: Record<string, string> = {}) => (await list(params)).items.map((row) => row.lastName);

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

    // Bea: delivered and paid count as spend; the cancelled one is her latest order but adds nothing.
    await createOrder(users.big, "big-delivered", OrderStatus.DELIVERED, 50_000, daysAgo(10));
    await createOrder(users.big, "big-paid", OrderStatus.PAID, 20_000, daysAgo(5));
    await createOrder(users.big, "big-cancelled", OrderStatus.CANCELLED, 90_000, daysAgo(2));
    // Sam: one unpaid order.
    await createOrder(users.small, "small-pending", OrderStatus.PENDING, 10_000, daysAgo(1));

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
    await runInRequest(customerJar, () => createSession(users.gate));
    for (const jar of bigJars) await runInRequest(jar, () => createSession(users.big));
    // An expired session: not a signed-in device, so the sheet leaves it out.
    await db.session.create({
      data: { tokenHash: `expired-${run}`, userId: users.big, expiresAt: daysAgo(1), lastSeenAt: daysAgo(31) },
    });
  });

  afterAll(async () => {
    await db.review.deleteMany({ where: { userId: { in: Object.values(users) } } });
    await db.order.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    // Sessions and addresses go with their users.
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  describe("the list", () => {
    it("finds the run's accounts, newest first, with their orders aggregated", async () => {
      const result = await list();
      expect(result.total).toBe(5);
      expect(result.items.map((row) => row.id)).toEqual([users.gate, users.admin, users.big, users.small, users.none]);

      const byId = new Map(result.items.map((row) => [row.id, row]));
      // Spend counts the delivered and the paid order, not the cancelled one; the pending one adds nothing.
      expect(byId.get(users.big)).toMatchObject({ orderCount: 3, totalSpent: 70_000 });
      expect(byId.get(users.small)).toMatchObject({ orderCount: 1, totalSpent: 0 });
      expect(byId.get(users.none)).toMatchObject({ orderCount: 0, totalSpent: 0, lastOrderAt: null });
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

    it("filters by role, newsletter and whether the account has ordered", async () => {
      expect(await names({ role: Role.ADMIN })).toEqual([`admin-${run}`]);
      expect(await names({ newsletter: "yes" })).toEqual([`none-${run}`]);
      expect(await names({ ordered: "yes" })).toEqual([`big-${run}`, `small-${run}`]);
      expect(await names({ ordered: "no" })).toEqual([`gate-${run}`, `admin-${run}`, `none-${run}`]);
      expect(await names({ ordered: "no", newsletter: "yes" })).toEqual([`none-${run}`]);
      // A value the list does not know is no filter at all.
      expect((await list({ role: "OWNER" })).total).toBe(5);
    });

    it("sorts by orders, spend and last order, never-ordered accounts last", async () => {
      expect(await names({ sort: "orders" })).toEqual([`big-${run}`, `small-${run}`, `gate-${run}`, `admin-${run}`, `none-${run}`]);
      expect(await names({ sort: "spend" })).toEqual([`big-${run}`, `gate-${run}`, `admin-${run}`, `small-${run}`, `none-${run}`]);
      expect(await names({ sort: "lastOrder" })).toEqual([
        `small-${run}`,
        `big-${run}`,
        `gate-${run}`,
        `admin-${run}`,
        `none-${run}`,
      ]);
      expect(await names({ sort: "lastOrder", dir: "asc" })).toEqual([
        `big-${run}`,
        `small-${run}`,
        `gate-${run}`,
        `admin-${run}`,
        `none-${run}`,
      ]);
      expect(await names({ sort: "joined", dir: "asc" })).toEqual([
        `none-${run}`,
        `small-${run}`,
        `big-${run}`,
        `admin-${run}`,
        `gate-${run}`,
      ]);
    });

    it("is for admins only", async () => {
      const query = CUSTOMER_LIST.parse({ q: run });
      await expect(asCustomer(() => listAdminCustomers(query))).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
      await expect(signedOut(() => listAdminCustomers(query))).rejects.toMatchObject({
        digest: expect.stringMatching(/^NEXT_REDIRECT;/),
      });
    });
  });

  describe("the sheet", () => {
    it("reads the profile, the figures and the latest records", async () => {
      const customer = await asAdmin(() => getAdminCustomer(users.big));
      expect(customer?.profile).toMatchObject({ id: users.big, email: `big@${domain}`, firstName: "Bea", role: Role.CUSTOMER });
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

    it("is for admins only", async () => {
      await expect(asCustomer(() => getAdminCustomer(users.big))).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
    });
  });

  describe("signing out everywhere", () => {
    it("refuses a customer caller and leaves the sessions alone", async () => {
      await expect(asCustomer(() => signOutCustomerEverywhereAction(users.big))).rejects.toMatchObject({
        digest: NOT_FOUND_DIGEST,
      });
      expect(await db.session.count({ where: { userId: users.big } })).toBe(3);
    });

    it("refuses the admin's own account, an unknown one and a malformed id", async () => {
      const self = await asAdmin(() => signOutCustomerEverywhereAction(users.admin));
      expect(self).toMatchObject({ ok: false, error: { code: "FORBIDDEN", message: SIGN_OUT_SELF_MESSAGE } });
      expect(await asAdmin(() => getCurrentUser())).toMatchObject({ id: users.admin });

      const unknown = await asAdmin(() => signOutCustomerEverywhereAction(UNKNOWN_ID));
      expect(unknown).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      const malformed = await asAdmin(() => signOutCustomerEverywhereAction(MALFORMED_ID));
      expect(malformed).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
      expect(cacheCalls.filter((call) => call.fn === "updateTag")).toEqual([]);
    });

    it("ends every session of the customer and expires their session read", async () => {
      expect(await runInRequest(bigJars[0], () => getCurrentUser())).toMatchObject({ id: users.big });

      const result = await asAdmin(() => signOutCustomerEverywhereAction(users.big));
      expect(result).toEqual({ ok: true, data: { signedOut: 2 }, message: `Bea big-${run} is signed out of 2 devices.` });
      expect(await db.session.count({ where: { userId: users.big } })).toBe(0);
      expect(cacheCalls).toContainEqual({ fn: "updateTag", args: [sessionUserTag(users.big)] });
      for (const jar of bigJars) expect(await runInRequest(jar, () => getCurrentUser())).toBeNull();
      // The admin's own session is untouched.
      expect(await asAdmin(() => getCurrentUser())).toMatchObject({ id: users.admin });

      const again = await asAdmin(() => signOutCustomerEverywhereAction(users.big));
      expect(again).toMatchObject({ ok: true, data: { signedOut: 0 }, message: `Bea big-${run} was not signed in anywhere.` });
    });
  });
});
