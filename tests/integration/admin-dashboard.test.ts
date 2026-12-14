import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { isValidElement, type ReactElement } from "react";

import { YourAccessPanel } from "@/components/admin/access/your-access-panel";
import {
  BestSellers,
  DailyRevenue,
  DashboardBody,
  DashboardSection,
  RecentOrders,
  WorkWaiting,
  type DashboardPanelKey,
} from "@/components/admin/dashboard";
import { periodDelta } from "@/components/admin/dashboard/format";
import { dashboardHref, parseDashboardPeriod } from "@/components/admin/dashboard/period";
import { EmptyState } from "@/components/admin/kit";
import { formatCount } from "@/components/admin/kit/format";
import {
  ALL_PERMISSIONS,
  closePermissions,
  describeAccess,
  effectivePermissions,
  isStrictlyBelow,
  OWNER_ROLE_ID,
  PRESET_ROLES,
  type Permission,
} from "@/domain/access";
import { ContactStatus, OrderStatus, ReviewStatus } from "@/generated/prisma/enums";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  dashboardWindows,
  getAdminNavCounts,
  getBestSellers,
  getDailyRevenue,
  getDashboardSales,
  getDashboardWorkWaiting,
  getRecentOrders,
  type AdminNavCounts,
  type DashboardWorkWaiting,
} from "@/server/admin";
import {
  getAccessContacts,
  getYourAccess,
  rankAccessContacts,
  type AccessContactCandidate,
} from "@/server/admin/access/contacts";

import { hasSeededDatabase } from "../setup/test-db";
import { createCommerceFixture, danishAddress, type CommerceFixture, type FixtureProduct } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";
import {
  asAccount,
  createStaff,
  destroyStaff,
  everythingBut,
  exactly,
  expectNotFoundDigest,
  grantOwner,
  type StaffFixture,
} from "./support/staff";

/*
 * The dashboard reads the whole store, and the test database is a copy of the seeded one. The sales
 * tests therefore set their clock in 2031, where nothing else was ever sold, so every figure they
 * check comes from the orders made here. The counts of what is waiting cover the store as it is,
 * so those tests compare against a reading taken before anything was made. Every test leaves the
 * store as it found it or works in a window of its own, so the suites pass in any order.
 */
const NOW = new Date("2031-03-15T10:30:00.000Z");
/** A year before NOW: no order of this file is ever paid then, in the period or the one before. */
const EMPTY_NOW = new Date("2030-03-15T10:30:00.000Z");
const at = (iso: string): Date => new Date(iso);

interface ItemSpec {
  product: Pick<FixtureProduct, "id" | "slug" | "name">;
  quantity: number;
  unitPrice: number;
}

interface OrderSpec {
  label: string;
  status: OrderStatus;
  paidAt: Date | null;
  placedAt?: Date;
  grandTotal: number;
  items?: ItemSpec[];
}

/** A reading taken as an Owner, who sees every count: each one is a number. */
type Counts<T> = { [K in keyof T]: number };

function everyCount<T extends object>(reading: T): Counts<T> {
  for (const [key, value] of Object.entries(reading)) {
    if (value === null) throw new Error(`An Owner's reading left out ${key}`);
  }
  return reading as Counts<T>;
}

/** The overview's parts by the component that renders each, as DashboardBody lays them out. */
const PANEL_COMPONENTS = new Map<unknown, DashboardPanelKey>([
  [DashboardSection, "sales"],
  [DailyRevenue, "daily-revenue"],
  [BestSellers, "best-sellers"],
  [WorkWaiting, "work-waiting"],
  [RecentOrders, "recent-orders"],
  [YourAccessPanel, "your-access"],
]);

/** Every element of a rendered Server Component's tree, props (fallbacks, actions) included, in order. */
function elementsOf(tree: unknown): ReactElement<Record<string, unknown>>[] {
  const found: ReactElement<Record<string, unknown>>[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!isValidElement<Record<string, unknown>>(node)) return;
    found.push(node);
    Object.values(node.props).forEach(visit);
  };
  visit(tree);
  return found;
}

/** The panels a body renders, as "key:index", skeletons left out. */
function panelsOf(tree: unknown): string[] {
  return elementsOf(tree).flatMap((element) => {
    const key = PANEL_COMPONENTS.get(element.type);
    return key ? [`${key}:${String(element.props.index)}`] : [];
  });
}

describe("dashboard period and changes", () => {
  it("reads the period from the URL, 30 days unless 7 or 90 is asked for", () => {
    expect(parseDashboardPeriod({})).toBe(30);
    expect(parseDashboardPeriod({ period: "7" })).toBe(7);
    expect(parseDashboardPeriod({ period: "90" })).toBe(90);
    expect(parseDashboardPeriod({ period: ["90", "7"] })).toBe(90);
    expect(parseDashboardPeriod({ period: "14" })).toBe(30);
    expect(parseDashboardPeriod({ period: "week" })).toBe(30);
    expect(dashboardHref(30)).toBe("/admin");
    expect(dashboardHref(7)).toBe("/admin?period=7");
  });

  it("prints a change against the previous period, or the amount when there was nothing before", () => {
    const options = { label: "vs previous 30 days", formatAmount: formatCount };
    expect(periodDelta(120, 100, options)).toEqual({
      value: "+20%",
      direction: "up",
      tone: "positive",
      label: "vs previous 30 days",
    });
    // A typographic minus, and one decimal below 10%.
    expect(periodDelta(95, 100, options)).toMatchObject({ value: "\u22125%", direction: "down", tone: "negative" });
    expect(periodDelta(1_075, 1_000, options)).toMatchObject({ value: "+7.5%" });
    expect(periodDelta(1_001, 1_000, options)).toMatchObject({ value: "+0.1%" });
    expect(periodDelta(100_001, 100_000, options)).toMatchObject({ value: "<0.1%", direction: "up" });
    expect(periodDelta(100, 100, options)).toMatchObject({ value: "0%", direction: "flat", tone: "neutral" });
    expect(periodDelta(5, 0, options)).toMatchObject({ value: "+05", direction: "up" });
  });
});

describe("who the Your access panel names", () => {
  const support = PRESET_ROLES.find((role) => role.id === "role-support")?.permissions ?? [];

  function candidate(userId: string, name: string, roleId: string, keys: readonly Permission[]): AccessContactCandidate {
    return { userId, name, roleId, isOwner: roleId === OWNER_ROLE_ID, permissions: effectivePermissions(roleId, keys) };
  }

  const CANDIDATES: AccessContactCandidate[] = [
    candidate("owner-z", "Zora Lind", OWNER_ROLE_ID, []),
    candidate("admin-b", "Bo Berg", "role-admin", ALL_PERMISSIONS),
    candidate("owner-a", "Astrid Lund", OWNER_ROLE_ID, []),
    // Holds the key and every Support key, and more: strictly above Support.
    candidate("custom-c", "Cai Holm", "role-c", [...support, "users.assign_role"]),
    // Holds the key but not Support's keys: not above Support, so the admin would refuse them.
    candidate("custom-d", "Dag Ek", "role-d", ["users.assign_role"]),
    // Above Support, without the key.
    candidate("manager-e", "Eir Dahl", "role-manager", PRESET_ROLES.find((role) => role.id === "role-manager")?.permissions ?? []),
  ];

  it("names the Owners first, then by name, only those the admin would let change the role, three at most", () => {
    const viewer = { userId: "viewer", roleId: "role-support", isOwner: false, permissions: closePermissions(support) };
    expect(rankAccessContacts(viewer, CANDIDATES).map((contact) => contact.name)).toEqual(["Astrid Lund", "Zora Lind", "Bo Berg"]);
    expect(rankAccessContacts(viewer, CANDIDATES, 10).map((contact) => contact.name)).toEqual([
      "Astrid Lund",
      "Zora Lind",
      "Bo Berg",
      "Cai Holm",
    ]);
  });

  it("names only Owners to an Admin, and only the other Owners to an Owner", () => {
    const admin = { userId: "viewer", roleId: "role-admin", isOwner: false, permissions: ALL_PERMISSIONS };
    expect(rankAccessContacts(admin, CANDIDATES).map((contact) => contact.id)).toEqual(["owner-a", "owner-z"]);
    const owner = { userId: "owner-a", roleId: OWNER_ROLE_ID, isOwner: true, permissions: ALL_PERMISSIONS };
    expect(rankAccessContacts(owner, CANDIDATES).map((contact) => contact.id)).toEqual(["owner-z"]);
  });
});

describe.skipIf(!hasSeededDatabase)("admin dashboard", () => {
  let fixture: CommerceFixture;
  const adminJar = new CookieJar();
  const customerJar = new CookieJar();
  let waitingBefore: Counts<DashboardWorkWaiting>;
  let navBefore: Counts<AdminNavCounts>;
  const orderNumbers = new Map<string, string>();
  /** Accounts made by this file, beside the fixture's own: removed after the run. */
  const userIds: string[] = [];
  const messageIds: string[] = [];

  const asAdmin = <T>(work: () => Promise<T>): Promise<T> => runInRequest(adminJar, work);

  async function createUser(label: string, createdAt?: Date): Promise<string> {
    const user = await db.user.create({
      data: {
        email: fixture.email(label),
        passwordHash: "not-a-real-hash",
        firstName: "Test",
        lastName: label,
        ...(createdAt ? { createdAt } : {}),
      },
      select: { id: true },
    });
    userIds.push(user.id);
    return user.id;
  }

  async function createOrder(spec: OrderSpec): Promise<void> {
    const number = `IT-${fixture.run}-${spec.label}`.toUpperCase();
    const items = spec.items ?? [];
    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    await db.order.create({
      data: {
        number,
        email: fixture.email(`order-${spec.label}`),
        status: spec.status,
        subtotal,
        shippingTotal: 0,
        taxTotal: 0,
        grandTotal: spec.grandTotal,
        shippingMethodName: "Ground",
        shippingAddress: danishAddress(spec.label),
        billingAddress: danishAddress(spec.label),
        placedAt: spec.placedAt ?? spec.paidAt ?? NOW,
        paidAt: spec.paidAt,
        items: {
          create: items.map((item) => ({
            productId: item.product.id,
            productSlug: item.product.slug,
            productName: item.product.name,
            variantName: "Graphite",
            sku: `${item.product.slug}-SKU`.toUpperCase(),
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            lineTotal: item.unitPrice * item.quantity,
          })),
        },
      },
    });
    orderNumbers.set(spec.label, number);
  }

  beforeAll(async () => {
    fixture = await createCommerceFixture();
    const adminId = await createUser("dashboard-admin");
    await grantOwner(adminId);
    const customerId = await createUser("dashboard-customer");
    await runInRequest(adminJar, () => createSession(adminId));
    await runInRequest(customerJar, () => createSession(customerId));
    // The fixture's catalog is already in; take the readings before the orders, messages and reviews.
    const [waiting, nav] = await asAdmin(() => Promise.all([getDashboardWorkWaiting(), getAdminNavCounts()]));
    waitingBefore = everyCount(waiting);
    navBefore = everyCount(nav);
  });

  afterAll(async () => {
    await db.contactMessage.deleteMany({ where: { id: { in: messageIds } } });
    await fixture.destroy();
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await destroyStaff();
  });

  describe("access", () => {
    it("answers a customer with not-found and sends a visitor to sign in", async () => {
      await expect(runInRequest(customerJar, () => getDashboardSales(30, NOW))).rejects.toThrow(
        "NEXT_HTTP_ERROR_FALLBACK;404",
      );
      await expect(runInRequest(customerJar, () => getAdminNavCounts())).rejects.toThrow(
        "NEXT_HTTP_ERROR_FALLBACK;404",
      );
      await expect(runInRequest(customerJar, () => getAccessContacts())).rejects.toThrow(
        "NEXT_HTTP_ERROR_FALLBACK;404",
      );
      await expect(runInRequest(new CookieJar(), () => getDashboardWorkWaiting())).rejects.toThrow("NEXT_REDIRECT");
      await expect(runInRequest(new CookieJar(), () => getYourAccess())).rejects.toThrow("NEXT_REDIRECT");
    });

    const READS: { name: string; needs: Permission; run: () => Promise<unknown> }[] = [
      { name: "getDashboardSales", needs: "reports.view", run: () => getDashboardSales(7, EMPTY_NOW) },
      { name: "getDailyRevenue", needs: "reports.view", run: () => getDailyRevenue(7, EMPTY_NOW) },
      { name: "getBestSellers", needs: "reports.view", run: () => getBestSellers(7, EMPTY_NOW) },
      { name: "getRecentOrders", needs: "orders.view", run: () => getRecentOrders(1) },
    ];

    it.each(READS)("$name is not found for staff with everything but $needs, and reads with exactly it", async (read) => {
      const refused = await createStaff(everythingBut(read.needs));
      const allowed = await createStaff(exactly(read.needs));
      await expectNotFoundDigest(asAccount(refused, read.run));
      await expect(asAccount(allowed, read.run)).resolves.toBeDefined();
    });
  });

  describe("what each role is counted", () => {
    const NO_COUNTS: DashboardWorkWaiting = {
      ordersToPack: null,
      ordersBeingPacked: null,
      newMessages: null,
      reviewsPending: null,
      productsLowOnStock: null,
      productsSoldOut: null,
    };

    interface Spy {
      mock: { calls: readonly unknown[] };
      mockClear: () => unknown;
      mockRestore: () => void;
    }

    /** The count reads behind the work waiting and the navigation, spied on so a skipped one shows. */
    function spyOnCounts(): Record<"orders" | "messages" | "reviews" | "products", Spy[]> {
      return {
        orders: [vi.spyOn(db.order, "groupBy"), vi.spyOn(db.order, "count")],
        messages: [vi.spyOn(db.contactMessage, "count")],
        reviews: [vi.spyOn(db.review, "count")],
        products: [vi.spyOn(db, "$queryRaw")],
      };
    }

    function calls(spies: readonly Spy[]): number {
      return spies.reduce((sum, spy) => sum + spy.mock.calls.length, 0);
    }

    function restore(spies: ReturnType<typeof spyOnCounts>): void {
      Object.values(spies).flat().forEach((spy) => spy.mockRestore());
    }

    it("counts nothing, and reads nothing, for a role without a list to count", async () => {
      const bare = await createStaff(["categories.view", "coupons.view", "customers.view"]);
      const spies = spyOnCounts();
      try {
        expect(await asAccount(bare, () => getDashboardWorkWaiting())).toEqual(NO_COUNTS);
        expect(await asAccount(bare, () => getAdminNavCounts())).toEqual({
          ordersToFulfil: null,
          newMessages: null,
          reviewsPending: null,
        });
        for (const area of Object.values(spies)) expect(calls(area)).toBe(0);
      } finally {
        restore(spies);
      }
    });

    it("reads only the counts of the lists a preset opens", async () => {
      const catalog = await createStaff("role-catalog");
      const support = await createStaff("role-support");
      const spies = spyOnCounts();
      try {
        const products = await asAccount(catalog, () => getDashboardWorkWaiting());
        expect(products).toEqual({
          ...NO_COUNTS,
          productsLowOnStock: waitingBefore.productsLowOnStock,
          productsSoldOut: waitingBefore.productsSoldOut,
        });
        expect(await asAccount(catalog, () => getAdminNavCounts())).toEqual({
          ordersToFulfil: null,
          newMessages: null,
          reviewsPending: null,
        });
        expect([calls(spies.orders), calls(spies.messages), calls(spies.reviews)]).toEqual([0, 0, 0]);
        expect(calls(spies.products)).toBeGreaterThan(0);

        spies.products.forEach((spy) => spy.mockClear());
        const answers = await asAccount(support, () => getDashboardWorkWaiting());
        expect(answers).toEqual({
          ordersToPack: waitingBefore.ordersToPack,
          ordersBeingPacked: waitingBefore.ordersBeingPacked,
          newMessages: waitingBefore.newMessages,
          reviewsPending: waitingBefore.reviewsPending,
          productsLowOnStock: null,
          productsSoldOut: null,
        });
        expect(calls(spies.products)).toBe(0);
        expect(await asAccount(support, () => getAdminNavCounts())).toEqual(navBefore);
      } finally {
        restore(spies);
      }
    });

    it("gives each navigation count its own key", async () => {
      const cases: [Permission, keyof AdminNavCounts][] = [
        ["orders.view", "ordersToFulfil"],
        ["messages.view", "newMessages"],
        ["reviews.view", "reviewsPending"],
      ];
      for (const [key, count] of cases) {
        const staff = await createStaff([key]);
        const reading = await asAccount(staff, () => getAdminNavCounts());
        expect(reading).toEqual({ ordersToFulfil: null, newMessages: null, reviewsPending: null, [count]: navBefore[count] });
      }
    });
  });

  describe("periods", () => {
    it("runs the period from midnight on its first day to now, and the previous one to the same time of day", () => {
      const week = dashboardWindows(7, NOW);
      expect(week.current).toEqual({ start: at("2031-03-09T00:00:00.000Z"), end: NOW });
      expect(week.previous).toEqual({ start: at("2031-03-02T00:00:00.000Z"), end: at("2031-03-08T10:30:00.000Z") });

      const quarter = dashboardWindows(90, NOW);
      expect(quarter.current.start).toEqual(at("2030-12-16T00:00:00.000Z"));
      expect(quarter.previous.start).toEqual(at("2030-09-17T00:00:00.000Z"));
      expect(quarter.previous.end).toEqual(at("2030-12-15T10:30:00.000Z"));
    });

    it("reads zeros, and no average, for a period without sales", async () => {
      const sales = await asAdmin(() => getDashboardSales(7, EMPTY_NOW));
      expect(sales).toEqual({
        period: 7,
        firstDay: "2030-03-09",
        lastDay: "2030-03-15",
        current: { revenue: 0, orders: 0, averageOrderValue: null, newCustomers: 0 },
        previous: { revenue: 0, orders: 0, averageOrderValue: null, newCustomers: 0 },
      });
      const daily = await asAdmin(() => getDailyRevenue(7, EMPTY_NOW));
      expect(daily.points.map((point) => point.day)).toEqual([
        "2030-03-09",
        "2030-03-10",
        "2030-03-11",
        "2030-03-12",
        "2030-03-13",
        "2030-03-14",
        "2030-03-15",
      ]);
      expect(daily.points.every((point) => point.revenue === 0 && point.orders === 0)).toBe(true);
      expect(await asAdmin(() => getBestSellers(7, EMPTY_NOW))).toEqual([]);
    });
  });

  describe("with sales on both sides of the boundaries", () => {
    const retired = { id: "itest-retired-product", slug: "retired-speaker", name: "Retired Speaker" };

    beforeAll(async () => {
      const { plenty, scarce, soldOut, backorder } = fixture.products;
      const orders: OrderSpec[] = [
        // The current week (from Mar 9, 00:00 to Mar 15, 10:30).
        {
          label: "first-moment",
          status: OrderStatus.PAID,
          paidAt: at("2031-03-09T00:00:00.000Z"),
          grandTotal: 10_000,
          items: [{ product: plenty, quantity: 2, unitPrice: 4_000 }],
        },
        {
          label: "delivered",
          status: OrderStatus.DELIVERED,
          paidAt: at("2031-03-12T08:00:00.000Z"),
          grandTotal: 20_000,
          items: [
            { product: plenty, quantity: 1, unitPrice: 4_000 },
            { product: soldOut, quantity: 3, unitPrice: 5_000 },
          ],
        },
        {
          label: "last-moment",
          status: OrderStatus.SHIPPED,
          paidAt: at("2031-03-15T10:29:59.000Z"),
          grandTotal: 30_000,
          items: [
            { product: scarce, quantity: 1, unitPrice: 25_000 },
            { product: retired, quantity: 1, unitPrice: 1_000 },
          ],
        },
        // Never sales: refunded, cancelled after payment, never paid.
        {
          label: "refunded",
          status: OrderStatus.REFUNDED,
          paidAt: at("2031-03-12T09:00:00.000Z"),
          grandTotal: 99_000,
          items: [{ product: backorder, quantity: 9, unitPrice: 11_000 }],
        },
        {
          label: "cancelled",
          status: OrderStatus.CANCELLED,
          paidAt: at("2031-03-13T09:00:00.000Z"),
          grandTotal: 99_000,
          items: [{ product: backorder, quantity: 9, unitPrice: 11_000 }],
        },
        { label: "unpaid", status: OrderStatus.PENDING, paidAt: null, placedAt: at("2031-03-14T12:00:00.000Z"), grandTotal: 99_000 },
        // Outside both periods: paid at `now` exactly, and after the previous period's cut.
        { label: "at-now", status: OrderStatus.PAID, paidAt: NOW, grandTotal: 99_000 },
        { label: "between", status: OrderStatus.PAID, paidAt: at("2031-03-08T23:59:59.999Z"), grandTotal: 99_000 },
        // The previous week (from Mar 2, 00:00 to Mar 8, 10:30).
        { label: "previous-first", status: OrderStatus.PROCESSING, paidAt: at("2031-03-02T00:00:00.000Z"), grandTotal: 12_000 },
        { label: "previous-last", status: OrderStatus.PAID, paidAt: at("2031-03-08T10:29:00.000Z"), grandTotal: 8_000 },
      ];
      for (const order of orders) await createOrder(order);

      await createUser("new-this-week", at("2031-03-10T09:00:00.000Z"));
      await createUser("new-this-morning", at("2031-03-15T10:00:00.000Z"));
      await grantOwner(await createUser("new-staff", at("2031-03-11T09:00:00.000Z")));
      // Staff below Owner keep CUSTOMER in the legacy role column: only the membership tells them apart.
      const support = await createStaff("role-support");
      await db.user.update({ where: { id: support.id }, data: { createdAt: at("2031-03-13T09:00:00.000Z") } });
      await createUser("new-last-week", at("2031-03-05T09:00:00.000Z"));

      const messages = await db.contactMessage.createManyAndReturn({
        data: [ContactStatus.NEW, ContactStatus.NEW, ContactStatus.READ].map((status, index) => ({
          name: "Test sender",
          email: fixture.email(`message-${index}`),
          topic: "order",
          message: "Created by the dashboard test.",
          status,
        })),
        select: { id: true },
      });
      messageIds.push(...messages.map((message) => message.id));

      // Reviews go with the fixture's products, so its destroy() removes them.
      await db.review.createMany({
        data: [ReviewStatus.PENDING, ReviewStatus.PUBLISHED].map((status, index) => ({
          productId: plenty.id,
          authorName: `Reviewer ${index}`,
          rating: 4,
          title: "Test review",
          body: "Created by the dashboard test.",
          status,
        })),
      });
    });

    it("counts paid sales from the first moment of the period up to now, and only customers as new customers", async () => {
      const sales = await asAdmin(() => getDashboardSales(7, NOW));
      expect(sales.current).toEqual({ revenue: 60_000, orders: 3, averageOrderValue: 20_000, newCustomers: 2 });
      expect(sales.previous).toEqual({ revenue: 20_000, orders: 2, averageOrderValue: 10_000, newCustomers: 1 });
    });

    it("sums the revenue per UTC day, with the days without sales", async () => {
      const { points } = await asAdmin(() => getDailyRevenue(7, NOW));
      expect(points.map((point) => [point.day, point.revenue, point.orders])).toEqual([
        ["2031-03-09", 10_000, 1],
        ["2031-03-10", 0, 0],
        ["2031-03-11", 0, 0],
        ["2031-03-12", 20_000, 1],
        ["2031-03-13", 0, 0],
        ["2031-03-14", 0, 0],
        ["2031-03-15", 30_000, 1],
      ]);
    });

    it("ranks best sellers by units, then revenue, and names a deleted product by what it sold as", async () => {
      const { plenty, scarce, soldOut } = fixture.products;
      const sellers = await asAdmin(() => getBestSellers(7, NOW));
      expect(sellers).toEqual([
        { productId: soldOut.id, name: soldOut.name, isListed: true, units: 3, revenue: 15_000 },
        { productId: plenty.id, name: plenty.name, isListed: true, units: 3, revenue: 12_000 },
        { productId: scarce.id, name: scarce.name, isListed: true, units: 1, revenue: 25_000 },
        { productId: retired.id, name: retired.name, isListed: false, units: 1, revenue: 1_000 },
      ]);
      expect(await asAdmin(() => getBestSellers(7, NOW, 2))).toEqual(sellers.slice(0, 2));
    });

    it("lists the latest orders first, whatever their state, named by their shipping address", async () => {
      // Placed in 2031, the orders of this file are the newest in the database.
      const recent = await asAdmin(() => getRecentOrders(3));
      expect(recent.map((order) => order.number)).toEqual([
        orderNumbers.get("at-now"),
        orderNumbers.get("last-moment"),
        orderNumbers.get("unpaid"),
      ]);
      expect(recent[1]).toMatchObject({
        customerName: "Ada last-moment",
        status: OrderStatus.SHIPPED,
        grandTotal: 30_000,
        currency: "USD",
        placedAt: "2031-03-15T10:29:59.000Z",
      });
    });

    it("counts what is waiting with the rules of the lists it links to", async () => {
      const waiting = await asAdmin(() => getDashboardWorkWaiting());
      expect(waiting).toEqual({
        // Paid: first-moment, at-now, between, previous-last. Being packed: previous-first.
        ordersToPack: waitingBefore.ordersToPack + 4,
        ordersBeingPacked: waitingBefore.ordersBeingPacked + 1,
        newMessages: waitingBefore.newMessages + 2,
        reviewsPending: waitingBefore.reviewsPending + 1,
        // The fixture's catalog was in before the first reading, so its stock levels do not move.
        productsLowOnStock: waitingBefore.productsLowOnStock,
        productsSoldOut: waitingBefore.productsSoldOut,
      });
    });

    it("adds the reviews to moderate to the navigation counts", async () => {
      expect(await asAdmin(() => getAdminNavCounts())).toEqual({
        ordersToFulfil: navBefore.ordersToFulfil + 5,
        newMessages: navBefore.newMessages + 2,
        reviewsPending: navBefore.reviewsPending + 1,
      });
    });
  });

  describe("the overview's panels", () => {
    const body = (account: { id: string }) =>
      asAccount(account, () => DashboardBody({ searchParams: Promise.resolve({}) }));

    it.each([
      [OWNER_ROLE_ID, ["sales:1", "daily-revenue:2", "best-sellers:3", "work-waiting:4", "recent-orders:5", "your-access:6"]],
      ["role-viewer", ["sales:1", "daily-revenue:2", "best-sellers:3", "work-waiting:4", "recent-orders:5", "your-access:6"]],
      ["role-catalog", ["work-waiting:1", "your-access:2"]],
      ["role-warehouse", ["work-waiting:1", "recent-orders:2", "your-access:3"]],
      ["role-support", ["work-waiting:1", "recent-orders:2", "your-access:3"]],
    ])("renders what %s may see, numbered without gaps", async (roleId, panels) => {
      const tree = await body(await createStaff(roleId));
      expect(panelsOf(tree)).toEqual(panels);
      expect(elementsOf(tree).some((element) => element.type === EmptyState)).toBe(false);
    });

    it("says so when the role opens no figure, and still shows its access", async () => {
      const tree = await body(await createStaff(["categories.view", "users.view"]));
      expect(panelsOf(tree)).toEqual(["your-access:1"]);
      const empty = elementsOf(tree).find((element) => element.type === EmptyState);
      expect(empty?.props).toMatchObject({
        title: "Your role opens no figures here.",
        description: "Use the navigation to reach your areas.",
      });
    });

    it("links the best sellers into Products only for a role that may open it", async () => {
      const bestSellers = (tree: unknown) => elementsOf(tree).find((element) => element.type === BestSellers);
      expect(bestSellers(await body(await createStaff("role-viewer")))?.props.canOpenProducts).toBe(true);
      expect(bestSellers(await body(await createStaff(["reports.view"])))?.props.canOpenProducts).toBe(false);
    });

    it("is not found for a customer and sends a visitor to sign in", async () => {
      await expect(runInRequest(customerJar, () => DashboardBody({ searchParams: Promise.resolve({}) }))).rejects.toThrow(
        "NEXT_HTTP_ERROR_FALLBACK;404",
      );
      await expect(asAccount(null, () => DashboardBody({ searchParams: Promise.resolve({}) }))).rejects.toThrow(
        "NEXT_REDIRECT",
      );
    });
  });

  describe("your access", () => {
    let viewer: StaffFixture;
    let owner: StaffFixture;
    let admin: StaffFixture;
    /** Who must never be named: disabled, without the key, peers, below the viewer. */
    const neverNamed: string[] = [];

    /** Whether the account behind a contact may change a Support member's role, from its row. */
    async function roleOf(userId: string): Promise<{ isOwner: boolean; permissions: Permission[] }> {
      const member = await db.staffMember.findUniqueOrThrow({
        where: { userId },
        select: { roleId: true, staffRole: { select: { permissions: true } }, user: { select: { disabledAt: true } } },
      });
      expect(member.user.disabledAt).toBeNull();
      return { isOwner: member.roleId === OWNER_ROLE_ID, permissions: effectivePermissions(member.roleId, member.staffRole.permissions) };
    }

    beforeAll(async () => {
      viewer = await createStaff("role-support");
      owner = await createStaff(OWNER_ROLE_ID);
      admin = await createStaff("role-admin");
      const disabledOwner = await createStaff(OWNER_ROLE_ID, { disabled: true });
      const manager = await createStaff("role-manager");
      const peer = await createStaff("role-support");
      const below = await createStaff(["users.assign_role", "users.view"]);
      neverNamed.push(viewer.id, disabledOwner.id, manager.id, peer.id, below.id);
    });

    /** Active Owners other than `exceptId`: the panel fills its places with them first. */
    async function activeOwners(exceptId: string): Promise<number> {
      return db.staffMember.count({ where: { roleId: OWNER_ROLE_ID, userId: { not: exceptId }, user: { disabledAt: null } } });
    }

    it("describes the role and names who can change it, Owners first", async () => {
      const mine = await asAccount(viewer, () => getYourAccess());
      const support = PRESET_ROLES.find((role) => role.id === "role-support");
      expect(mine).toMatchObject({
        roleName: "Support",
        description: "Answers customers.",
        access: describeAccess(support?.permissions ?? []),
      });
      expect(mine.contacts).toEqual(await asAccount(viewer, () => getAccessContacts()));

      const contacts = mine.contacts;
      expect(contacts.length).toBeGreaterThan(0);
      expect(contacts.length).toBeLessThanOrEqual(3);
      for (const id of neverNamed) expect(contacts.map((contact) => contact.id)).not.toContain(id);
      const roles = await Promise.all(contacts.map((contact) => roleOf(contact.id)));
      for (const role of roles) {
        expect(role.permissions).toContain("users.assign_role");
        expect(role.isOwner || isStrictlyBelow(support?.permissions ?? [], role.permissions)).toBe(true);
      }
      const owners = Math.min(3, await activeOwners(viewer.id));
      expect(roles.map((role) => role.isOwner)).toEqual(contacts.map((_, position) => position < owners));
    });

    it("names only Owners to an Admin, and never the Owner themselves", async () => {
      for (const account of [admin, owner]) {
        const contacts = await asAccount(account, () => getAccessContacts());
        expect(contacts.map((contact) => contact.id)).not.toContain(account.id);
        expect(contacts).toHaveLength(Math.min(3, await activeOwners(account.id)));
        for (const contact of contacts) expect((await roleOf(contact.id)).isOwner).toBe(true);
        for (const id of neverNamed) expect(contacts.map((contact) => contact.id)).not.toContain(id);
      }
    });
  });

  describe("stock levels", () => {
    it("counts a published product as low while it still sells, and sold out once nothing is left", async () => {
      const { plenty } = fixture.products;
      const [first, second] = plenty.variantIds;
      try {
        await db.inventory.update({ where: { variantId: first }, data: { quantity: 3 } });
        const low = everyCount(await asAdmin(() => getDashboardWorkWaiting()));
        expect(low.productsLowOnStock - waitingBefore.productsLowOnStock).toBe(1);
        expect(low.productsSoldOut).toBe(waitingBefore.productsSoldOut);

        // Units held for carts do not count as stock.
        await db.inventory.update({ where: { variantId: first }, data: { quantity: 2, reserved: 2 } });
        await db.inventory.update({ where: { variantId: second }, data: { quantity: 0 } });
        const out = everyCount(await asAdmin(() => getDashboardWorkWaiting()));
        expect(out.productsLowOnStock).toBe(waitingBefore.productsLowOnStock);
        expect(out.productsSoldOut - waitingBefore.productsSoldOut).toBe(1);
      } finally {
        // Back to the fixture's 50 units a colourway, for the tests that count stock after this one.
        await db.inventory.updateMany({
          where: { variantId: { in: plenty.variantIds } },
          data: { quantity: 50, reserved: 0 },
        });
      }
    });
  });
});
