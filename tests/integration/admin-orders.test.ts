import { afterAll, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

/**
 * Stands in for Stripe on the orders this suite turns into Stripe orders (they are placed with the
 * demo provider). `providerHook.run`, when set, runs once inside the next refund or void: it is how a
 * test makes another change land while the provider is moving the money.
 */
const { fakeStripe, providerHook } = vi.hoisted(() => {
  const hook: { run: (() => Promise<void>) | null } = { run: null };
  const answer = async (): Promise<{ ok: true } | { ok: false; reason: string }> => {
    const run = hook.run;
    hook.run = null;
    if (run) await run();
    return { ok: true };
  };
  return {
    providerHook: hook,
    fakeStripe: {
      kind: "STRIPE" as const,
      getMode: () => ({ provider: "STRIPE" as const, isTestMode: true, label: "Card payment", description: "Test" }),
      startPayment: async (): Promise<never> => {
        throw new Error("This suite places its orders with the demo provider.");
      },
      refundPayment: vi.fn(answer),
      voidPayment: vi.fn(answer),
    },
  };
});

vi.mock("@/lib/payments", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/payments")>();
  return {
    ...original,
    getPaymentProviderFor: (kind: "DEMO" | "STRIPE") =>
      kind === "STRIPE" ? fakeStripe : original.getPaymentProviderFor(kind),
  };
});
vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sendEmail: async () => {},
}));

import { addOrderNoteAction, changeOrderAction, shipOrderAction } from "@/actions/admin/orders";
import { orderSteps, type ConfirmOrderStep } from "@/components/admin/orders/order-steps";
import type { OrderState } from "@/domain/orders";
import { FulfillmentStatus, OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  availableOrderActions,
  ORDER_LIST,
  type OrderActionInput,
  type OrderActionIntent,
  type OrderStatuses,
} from "@/lib/validation/admin/orders";
import { getAdminOrderSheet, listAdminOrders, type AdminOrderRow, type AdminOrderSheet } from "@/server/admin";
import { ORDER_STEP_REQUIREMENT } from "@/server/admin/orders";
import { CacheTags, productTags } from "@/server/cache-tags";
import { addCartLine } from "@/server/cart";
import { placeOrder } from "@/server/checkout";
import { applyOrderTransition } from "@/server/orders";
import type { SessionUser } from "@/types/account";
import { IDLE_FORM_STATE } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { checkoutInput, createCommerceFixture, danishAddress, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";
import {
  asAccount,
  createStaff,
  destroyStaff,
  everythingBut,
  exactly,
  expectForbidden,
  expectNotFoundDigest,
  grantOwner,
  type StaffFixture,
} from "./support/staff";

/**
 * The admin's orders: the list (search, filters, sorts and pages in the database), the order sheet,
 * and the steps staff take there. The list's own orders carry the run id in their numbers, and every
 * scoped search includes it, so the seeded orders neither leak into the results nor change; only the
 * page test reads the whole list. The steps run on demo-paid orders placed through checkout. The
 * behaviour runs as an Owner; "who may do what" runs each guard and each step as the roles that hold
 * or lack its key.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";
/** Well-formed, but no order has it. */
const UNKNOWN_ID = "cordersunknown000000000000";
const MALFORMED_ID = "../../etc/passwd";
/** A paid order that nothing has happened to yet. */
const PAID: OrderStatuses = {
  status: OrderStatus.PAID,
  paymentStatus: PaymentStatus.SUCCEEDED,
  fulfillmentStatus: FulfillmentStatus.UNFULFILLED,
};
const STALE_ORDER_MESSAGE = "This order changed at the same moment. Reload it and try again.";
const SIGNED_OUT = { digest: expect.stringMatching(/^NEXT_REDIRECT;/) };

function ago(milliseconds: number): Date {
  return new Date(Date.now() - milliseconds);
}

function tagUpdates(): unknown[] {
  return cacheCalls.filter((call) => call.fn === "updateTag").map((call) => call.args[0]);
}

function refreshCount(): number {
  return cacheCalls.filter((call) => call.fn === "refresh").length;
}

function formData(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

function orderState(orderId: string) {
  return db.order.findUniqueOrThrow({
    where: { id: orderId },
    select: {
      status: true,
      paymentStatus: true,
      fulfillmentStatus: true,
      carrier: true,
      trackingNumber: true,
      shippedAt: true,
      cancelledAt: true,
    },
  });
}

async function statusesOf(orderId: string): Promise<OrderStatuses> {
  const { status, paymentStatus, fulfillmentStatus } = await orderState(orderId);
  return { status, paymentStatus, fulfillmentStatus };
}

function paymentOf(orderId: string) {
  return db.payment.findFirstOrThrow({ where: { orderId }, select: { provider: true, status: true } });
}

function confirmStep(sheet: AdminOrderSheet | null, intent: OrderActionIntent): ConfirmOrderStep {
  const step = sheet ? orderSteps(sheet).find((candidate) => candidate.intent === intent) : undefined;
  if (step?.kind !== "confirm") throw new Error(`The sheet does not offer ${intent} with a confirmation.`);
  return step;
}

function eventsBy(orderId: string, actorId: string) {
  return db.orderEvent.findMany({
    where: { orderId, actorId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { type: true, message: true },
  });
}

describe.skipIf(!hasSeededDatabase)("admin orders", () => {
  let fixture: CommerceFixture;
  let admin: SessionUser;
  const adminJar = new CookieJar();
  const customerJar = new CookieJar();
  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  const asCustomer = <T>(work: () => Promise<T>) => runInRequest(customerJar, work);
  const signedOut = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);

  /** Nobody but staff gets past the guard: a visitor is sent to sign in, a customer finds nothing. */
  async function expectStaffOnly(work: () => Promise<unknown>): Promise<void> {
    await expect(asCustomer(work)).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
    await expect(signedOut(work)).rejects.toMatchObject(SIGNED_OUT);
  }

  /** A demo-paid guest order of one unit of the fixture's plenty product, placed through checkout. */
  async function placePaidOrder(label: string): Promise<{ id: string; number: string }> {
    const jar = new CookieJar();
    const variantId = fixture.products.plenty.variantIds[0];
    await runInRequest(jar, () => addCartLine(null, { variantId, quantity: 1 }));
    const placed = await runInRequest(jar, () => placeOrder(null, checkoutInput(fixture, { email: fixture.email(label) })));
    if (!placed.ok) throw new Error(placed.error.message);
    return db.order.findUniqueOrThrow({
      where: { number: placed.data.outcome.orderNumber },
      select: { id: true, number: true },
    });
  }

  /**
   * An order paid on a Stripe page (`fakeStripe`), or still waiting there with `isPending`: a
   * demo order whose payment is made Stripe's, since placing one would need Stripe.
   */
  async function placeStripeOrder(label: string, isPending = false): Promise<{ id: string; number: string }> {
    const order = await placePaidOrder(label);
    await db.payment.updateMany({
      where: { orderId: order.id },
      data: {
        provider: "STRIPE",
        providerRef: `cs_test_${order.number}`,
        method: "card",
        ...(isPending ? { status: PaymentStatus.PENDING } : {}),
      },
    });
    if (isPending) {
      await db.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PENDING, paymentStatus: PaymentStatus.PENDING, paidAt: null },
      });
    }
    return order;
  }

  /** A step as the sheet sends it: with the statuses the order is in now, unless `fields` says otherwise. */
  async function takeStep(orderId: string, intent: OrderActionIntent, fields: Partial<OrderActionInput> = {}) {
    const expected = fields.expected ?? (await statusesOf(orderId));
    return asAdmin(() => changeOrderAction({ orderId, intent, ...fields, expected }));
  }

  /** The shipping form as the sheet sends it, with the statuses it was opened for. */
  async function shipForm(orderId: string, fields: Record<string, string>, expected?: OrderStatuses): Promise<FormData> {
    const shown = expected ?? (await statusesOf(orderId));
    return formData({
      orderId,
      expectedStatus: shown.status,
      expectedPaymentStatus: shown.paymentStatus,
      expectedFulfillmentStatus: shown.fulfillmentStatus,
      ...fields,
    });
  }

  beforeAll(async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    fixture = await createCommerceFixture();
    admin = await fixture.createCustomer("orders-admin");
    await grantOwner(admin.id);
    const customer = await fixture.createCustomer("orders-customer");
    await runInRequest(adminJar, () => createSession(admin.id));
    await runInRequest(customerJar, () => createSession(customer.id));
  });

  afterAll(async () => {
    // Removes the run's orders (by email domain), its users and their sessions, and its catalogue.
    await fixture.destroy();
    await destroyStaff();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    resetCacheCalls();
    fakeStripe.refundPayment.mockClear();
    fakeStripe.voidPayment.mockClear();
    providerHook.run = null;
  });

  // ───────────────────────────── The list ─────────────────────────────

  describe("the list", () => {
    /** The number prefix of this run's list orders: a search for it finds them and nothing else. */
    let scope = "";
    const numbers: Record<string, string> = {};

    interface ListOrderSpec {
      key: "A" | "B" | "C" | "D" | "E";
      email: string;
      firstName: string;
      lastName: string;
      userId?: string;
      status: OrderStatus;
      paymentStatus: PaymentStatus;
      fulfillmentStatus: FulfillmentStatus;
      grandTotal: number;
      ageDays: number;
      quantities: number[];
    }

    async function createListOrder(spec: ListOrderSpec): Promise<void> {
      const address = { ...danishAddress(spec.lastName), firstName: spec.firstName };
      const number = `${scope}${spec.key}`;
      await db.order.create({
        data: {
          number,
          email: spec.email,
          userId: spec.userId ?? null,
          status: spec.status,
          paymentStatus: spec.paymentStatus,
          fulfillmentStatus: spec.fulfillmentStatus,
          subtotal: spec.grandTotal,
          shippingTotal: 0,
          taxTotal: 0,
          grandTotal: spec.grandTotal,
          shippingMethodName: "Ground",
          shippingAddress: address,
          billingAddress: address,
          placedAt: ago(spec.ageDays * DAY_MS),
          items: {
            create: spec.quantities.map((quantity, index) => ({
              productSlug: fixture.products.plenty.slug,
              productName: fixture.products.plenty.name,
              variantName: "graphite",
              sku: `IT-${spec.key}-${index}`,
              unitPrice: 10_000,
              quantity,
              lineTotal: 10_000 * quantity,
            })),
          },
        },
      });
      numbers[spec.key] = number;
    }

    const list = (params: Record<string, string>) => asAdmin(() => listAdminOrders(ORDER_LIST.parse(params)));
    const numbersOf = (rows: readonly AdminOrderRow[]) => rows.map((row) => row.number);
    const expected = (keys: string) => [...keys].map((key) => numbers[key]);

    beforeAll(async () => {
      scope = `SOT-${fixture.run.toUpperCase()}`;
      const accountHolder = await fixture.createCustomer("brekke");
      const specs: ListOrderSpec[] = [
        {
          key: "A",
          email: fixture.email("astrid"),
          firstName: "Astrid",
          lastName: "Strandqvist",
          status: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.SUCCEEDED,
          fulfillmentStatus: FulfillmentStatus.DELIVERED,
          grandTotal: 50_000,
          ageDays: 3,
          quantities: [1, 2],
        },
        {
          key: "B",
          email: fixture.email("bo"),
          firstName: "Bo",
          lastName: "Lund",
          status: OrderStatus.SHIPPED,
          paymentStatus: PaymentStatus.SUCCEEDED,
          fulfillmentStatus: FulfillmentStatus.IN_TRANSIT,
          grandTotal: 120_000,
          ageDays: 10,
          quantities: [1],
        },
        {
          key: "C",
          email: fixture.email("cleo"),
          firstName: "Cleo",
          lastName: "Holm",
          status: OrderStatus.PAID,
          paymentStatus: PaymentStatus.SUCCEEDED,
          fulfillmentStatus: FulfillmentStatus.UNFULFILLED,
          grandTotal: 20_000,
          ageDays: 45,
          quantities: [1],
        },
        {
          key: "D",
          email: fixture.email("dan"),
          firstName: "Dan",
          lastName: "Berg",
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.REFUNDED,
          fulfillmentStatus: FulfillmentStatus.UNFULFILLED,
          grandTotal: 80_000,
          ageDays: 120,
          quantities: [2],
        },
        {
          // The account's name is the only thing that names Brekke on this order.
          key: "E",
          email: fixture.email("eve-order"),
          firstName: "Ada",
          lastName: "Lovelace",
          userId: accountHolder.id,
          status: OrderStatus.REFUNDED,
          paymentStatus: PaymentStatus.REFUNDED,
          fulfillmentStatus: FulfillmentStatus.RETURNED,
          grandTotal: 30_000,
          ageDays: 1,
          quantities: [1],
        },
      ];
      for (const spec of specs) await createListOrder(spec);
    });

    it("is for staff who may see orders", async () => {
      const read = () => listAdminOrders(ORDER_LIST.parse({ q: scope }));
      await expectStaffOnly(read);
      await expectNotFoundDigest(asAccount(await createStaff(everythingBut("orders.view")), read));
      expect((await asAccount(await createStaff(exactly("orders.view")), read)).total).toBe(5);
    });

    it("leads with the newest order and shows each row's facts", async () => {
      const result = await list({ q: scope });
      expect(numbersOf(result.items)).toEqual(expected("EABCD"));
      expect(result.total).toBe(5);
      expect(result.items[1]).toMatchObject({
        number: numbers.A,
        customerName: "Astrid Strandqvist",
        email: fixture.email("astrid"),
        itemCount: 3,
        grandTotal: 50_000,
        status: OrderStatus.DELIVERED,
        paymentStatus: PaymentStatus.SUCCEEDED,
        fulfillmentStatus: FulfillmentStatus.DELIVERED,
      });
    });

    it("finds an order by its number, in any case", async () => {
      expect(numbersOf((await list({ q: numbers.C })).items)).toEqual([numbers.C]);
      expect(numbersOf((await list({ q: numbers.C.toLowerCase() })).items)).toEqual([numbers.C]);
    });

    it("finds an order by the email it was placed with, in any case", async () => {
      expect(numbersOf((await list({ q: fixture.email("bo") })).items)).toEqual([numbers.B]);
      expect(numbersOf((await list({ q: fixture.email("bo").toUpperCase() })).items)).toEqual([numbers.B]);
    });

    it("finds an order by the name on its address or on its account; every word must match", async () => {
      expect(numbersOf((await list({ q: `${scope} strandqvist` })).items)).toEqual([numbers.A]);
      expect(numbersOf((await list({ q: `${scope} STRANDQVIST` })).items)).toEqual([numbers.A]);
      expect(numbersOf((await list({ q: `${scope} brekke` })).items)).toEqual([numbers.E]);
      expect((await list({ q: `${scope} lund strandqvist` })).total).toBe(0);
    });

    it("filters by order status, payment, fulfilment and age, alone and together", async () => {
      expect(numbersOf((await list({ q: scope, status: "SHIPPED" })).items)).toEqual(expected("B"));
      expect(numbersOf((await list({ q: scope, payment: "REFUNDED" })).items)).toEqual(expected("ED"));
      expect(numbersOf((await list({ q: scope, fulfilment: "UNFULFILLED" })).items)).toEqual(expected("CD"));
      expect(numbersOf((await list({ q: scope, placed: "7" })).items)).toEqual(expected("EA"));
      expect(numbersOf((await list({ q: scope, placed: "30" })).items)).toEqual(expected("EAB"));
      expect(numbersOf((await list({ q: scope, placed: "90" })).items)).toEqual(expected("EABC"));
      expect(numbersOf((await list({ q: scope, payment: "SUCCEEDED", placed: "30" })).items)).toEqual(expected("AB"));
    });

    it("ignores a filter value it does not know instead of failing", async () => {
      expect((await list({ q: scope, status: "LOST", placed: "365" })).total).toBe(5);
    });

    it("sorts by placed date, total and number, both ways", async () => {
      expect(numbersOf((await list({ q: scope, dir: "asc" })).items)).toEqual(expected("DCBAE"));
      expect(numbersOf((await list({ q: scope, sort: "total" })).items)).toEqual(expected("BDAEC"));
      expect(numbersOf((await list({ q: scope, sort: "total", dir: "asc" })).items)).toEqual(expected("CEADB"));
      expect(numbersOf((await list({ q: scope, sort: "number" })).items)).toEqual(expected("ABCDE"));
      expect(numbersOf((await list({ q: scope, sort: "number", dir: "desc" })).items)).toEqual(expected("EDCBA"));
    });

    it("pages through every order in the database, and serves the last page for one past the end", async () => {
      const total = await db.order.count();
      const first = await list({ per: "25" });
      const second = await list({ per: "25", page: "2" });
      expect(first).toMatchObject({ total, page: 1, perPage: 25, pageCount: Math.ceil(total / 25) });
      expect(first.items).toHaveLength(25);
      expect(second.items).toHaveLength(Math.min(25, total - 25));
      const firstIds = new Set(first.items.map((row) => row.id));
      expect(second.items.some((row) => firstIds.has(row.id))).toBe(false);

      const pastTheEnd = await list({ per: "100", page: "9999" });
      expect(pastTheEnd.page).toBe(pastTheEnd.pageCount);
      expect(pastTheEnd.items).toHaveLength(total - (pastTheEnd.pageCount - 1) * 100);
    });
  });

  // ───────────────────────────── The sheet ─────────────────────────────

  describe("the sheet", () => {
    it("is for staff who may see orders, and an unknown or malformed id is no order", async () => {
      const order = await placePaidOrder("sheet-gate");
      const read = () => getAdminOrderSheet(order.id);
      await expectStaffOnly(read);
      await expectNotFoundDigest(asAccount(await createStaff(everythingBut("orders.view")), read));
      expect((await asAccount(await createStaff(exactly("orders.view")), read))?.order.number).toBe(order.number);
      expect(await asAdmin(() => getAdminOrderSheet(UNKNOWN_ID))).toBeNull();
      expect(await asAdmin(() => getAdminOrderSheet(MALFORMED_ID))).toBeNull();
    });

    it("holds the order, its history newest first, its payment, and only the steps it can take", async () => {
      const order = await placePaidOrder("sheet");
      const sheet = await asAdmin(() => getAdminOrderSheet(order.id));
      if (!sheet) throw new Error("The sheet is missing.");

      expect(sheet.order.number).toBe(order.number);
      expect(sheet.account).toBeNull();
      expect(sheet.actions).toEqual(["startPacking", "markPacked", "ship", "cancel"]);
      expect(sheet.withheldStepsNote).toBeNull();
      expect(sheet.allowed).toEqual({ addNote: true, openProducts: true, openAccount: null });
      expect(sheet.events.map((event) => event.message)).toEqual(["Payment confirmed", "Order placed"]);
      expect(sheet.events.every((event) => event.actorName === null && !event.isNote)).toBe(true);
      expect(sheet.payments).toEqual([
        expect.objectContaining({ provider: "DEMO", status: PaymentStatus.SUCCEEDED, failureReason: null }),
      ]);
      expect(sheet.canSettleExternally).toBe(false);
      expect(sheet.productIds[sheet.order.items[0].id]).toBe(fixture.products.plenty.id);
      expect(sheet.carriers.length).toBeGreaterThan(0);
      expect(new Set(sheet.carriers).size).toBe(sheet.carriers.length);
    });

    it("offers each state its own steps", () => {
      const now = new Date();
      const state = (status: OrderStatus, paymentStatus: PaymentStatus, fulfillmentStatus: FulfillmentStatus): OrderState => ({
        status,
        paymentStatus,
        fulfillmentStatus,
        paidAt: null,
        shippedAt: null,
        deliveredAt: null,
        cancelledAt: null,
      });
      const noOpenPage = { hasOpenProviderAttempt: false };
      const steps = (...args: Parameters<typeof state>) => availableOrderActions(state(...args), now, noOpenPage);

      expect(steps("PENDING", "PENDING", "UNFULFILLED")).toEqual(["markPaid", "cancel"]);
      // The customer can still pay on the provider's page: marking it paid by hand could charge twice.
      const openPage = { hasOpenProviderAttempt: true };
      expect(availableOrderActions(state("PENDING", "PENDING", "UNFULFILLED"), now, openPage)).toEqual(["cancel"]);
      expect(steps("PROCESSING", "SUCCEEDED", "UNFULFILLED")).toEqual(["markPacked", "ship", "cancel"]);
      expect(steps("PROCESSING", "SUCCEEDED", "PACKED")).toEqual(["ship", "cancel"]);
      expect(steps("SHIPPED", "SUCCEEDED", "SHIPPED")).toEqual([
        "markInTransit",
        "markOutForDelivery",
        "markDelivered",
        "markReturned",
        "refund",
      ]);
      expect(steps("DELIVERED", "SUCCEEDED", "DELIVERED")).toEqual(["markReturned", "refund"]);
      expect(steps("DELIVERED", "SUCCEEDED", "RETURNED")).toEqual(["refund"]);
      expect(steps("REFUNDED", "REFUNDED", "IN_TRANSIT")).toEqual(["markOutForDelivery", "markDelivered", "markReturned"]);
      expect(steps("REFUNDED", "REFUNDED", "RETURNED")).toEqual([]);
      expect(steps("CANCELLED", "REFUNDED", "UNFULFILLED")).toEqual([]);
    });
  });

  // ───────────────────────────── The steps ─────────────────────────────

  describe("the steps", () => {
    it("refuse a visitor, a customer and staff without their key, and leave the order as it was", async () => {
      const order = await placePaidOrder("refused");
      const before = await orderState(order.id);
      const eventCount = await db.orderEvent.count({ where: { orderId: order.id } });
      const step = () => changeOrderAction({ orderId: order.id, intent: "startPacking", expected: PAID });
      const shipping = await shipForm(order.id, { carrier: "PostNord" });
      const ship = () => shipOrderAction(IDLE_FORM_STATE, shipping);
      const note = () => addOrderNoteAction(IDLE_FORM_STATE, formData({ orderId: order.id, note: "Hello" }));

      for (const work of [step, ship, note]) await expectStaffOnly(work);
      expect(refreshCount()).toBe(0);
      // Staff holding every key but the one the action asks for: refused in words, and the sheet re-renders.
      expectForbidden(await asAccount(await createStaff(everythingBut(ORDER_STEP_REQUIREMENT)), step));
      expectForbidden(await asAccount(await createStaff(everythingBut("orders.fulfil")), ship));
      expectForbidden(await asAccount(await createStaff(everythingBut("orders.note")), note));

      expect(await orderState(order.id)).toEqual(before);
      expect(await db.orderEvent.count({ where: { orderId: order.id } })).toBe(eventCount);
      expect(tagUpdates()).toEqual([]);
      expect(refreshCount()).toBe(3);
    });

    it("let staff holding exactly what each one needs past the guard", async () => {
      const order = await placePaidOrder("exactly");
      const stepper = await createStaff(exactly(ORDER_STEP_REQUIREMENT));
      const shipper = await createStaff(exactly("orders.fulfil"));
      const writer = await createStaff(exactly("orders.note"));

      const packing = await asAccount(stepper, () =>
        changeOrderAction({ orderId: order.id, intent: "startPacking", expected: PAID }),
      );
      expect(packing).toEqual({ ok: true, data: undefined, message: `${order.number} is being packed.` });
      const shipping = await shipForm(order.id, { carrier: "Fixture Freight" });
      expect(await asAccount(shipper, () => shipOrderAction(IDLE_FORM_STATE, shipping))).toMatchObject({ status: "success" });
      const noting = formData({ orderId: order.id, note: "Left with the neighbour." });
      expect(await asAccount(writer, () => addOrderNoteAction(IDLE_FORM_STATE, noting))).toMatchObject({ status: "success" });

      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.SHIPPED, carrier: "Fixture Freight" });
      expect(await eventsBy(order.id, stepper.id)).toEqual([{ type: "status_changed", message: "Order is being packed" }]);
      expect(await eventsBy(order.id, shipper.id)).toContainEqual({ type: "status_changed", message: "Order shipped" });
      expect(await eventsBy(order.id, writer.id)).toEqual([{ type: "note", message: "Left with the neighbour." }]);
    });

    it("refuse bad input before they read the order", async () => {
      const unknownStep = await asAdmin(() =>
        changeOrderAction({ orderId: UNKNOWN_ID, intent: "teleport" as unknown as "ship", expected: PAID }),
      );
      expect(unknownStep).toMatchObject({ ok: false, error: { code: "VALIDATION", fieldErrors: { intent: expect.any(Array) } } });
      const malformed = await asAdmin(() =>
        changeOrderAction({ orderId: MALFORMED_ID, intent: "startPacking", expected: PAID }),
      );
      expect(malformed).toMatchObject({ ok: false, error: { code: "VALIDATION", fieldErrors: { orderId: expect.any(Array) } } });
      const unanchored = await asAdmin(() =>
        changeOrderAction({ orderId: UNKNOWN_ID, intent: "startPacking" } as unknown as OrderActionInput),
      );
      expect(unanchored).toMatchObject({ ok: false, error: { code: "VALIDATION", fieldErrors: { expected: expect.any(Array) } } });
      const missing = await asAdmin(() => changeOrderAction({ orderId: UNKNOWN_ID, intent: "startPacking", expected: PAID }));
      expect(missing).toEqual({ ok: false, error: { code: "NOT_FOUND", message: "This order no longer exists." } });
      expect(tagUpdates()).toEqual([]);
    });

    it("refuse a step the order cannot take, in the state machine's words, and re-render the sheet", async () => {
      const order = await placePaidOrder("disallowed");
      const before = await orderState(order.id);

      const delivered = await takeStep(order.id, "markDelivered");
      expect(delivered).toEqual({
        ok: false,
        error: { code: "CONFLICT", message: 'A parcel that is "not packed yet" cannot become "delivered".' },
      });
      const refund = await takeStep(order.id, "refund", { reason: "Changed their mind." });
      expect(refund).toMatchObject({ ok: false, error: { code: "CONFLICT", message: expect.stringContaining("cancel the order instead") } });

      expect(await orderState(order.id)).toEqual(before);
      expect(await eventsBy(order.id, admin.id)).toEqual([]);
      expect(tagUpdates()).toEqual([]);
      expect(refreshCount()).toBe(2);
    });

    it("take an allowed step as the administrator, write its event and expire the orders", async () => {
      const order = await placePaidOrder("packing");
      const result = await takeStep(order.id, "startPacking");

      expect(result).toEqual({ ok: true, data: undefined, message: `${order.number} is being packed.` });
      expect(await orderState(order.id)).toMatchObject({
        status: OrderStatus.PROCESSING,
        fulfillmentStatus: FulfillmentStatus.UNFULFILLED,
      });
      expect(await eventsBy(order.id, admin.id)).toEqual([{ type: "status_changed", message: "Order is being packed" }]);
      expect(tagUpdates()).toEqual([CacheTags.orders]);
      expect(refreshCount()).toBe(0);
      expect((await asAdmin(() => getAdminOrderSheet(order.id)))?.actions).toEqual(["markPacked", "ship", "cancel"]);
    });

    it("refuse a step sent twice or from an older page, and write nothing for it", async () => {
      const order = await placePaidOrder("twice");
      const shown = await statusesOf(order.id);
      expect(await takeStep(order.id, "startPacking", { expected: shown })).toMatchObject({ ok: true });
      const after = await orderState(order.id);
      const events = await eventsBy(order.id, admin.id);
      resetCacheCalls();

      const movedOn = `${order.number} changed after this page was loaded, so nothing was done. Check where it stands now, then try again.`;
      expect(await takeStep(order.id, "startPacking", { expected: shown })).toEqual({
        ok: false,
        error: { code: "CONFLICT", message: movedOn },
      });
      expect(await takeStep(order.id, "cancel", { expected: shown, reason: "Sent from the older tab." })).toEqual({
        ok: false,
        error: { code: "CONFLICT", message: movedOn },
      });
      expect(await orderState(order.id)).toEqual(after);
      expect(await eventsBy(order.id, admin.id)).toEqual(events);
      expect(refreshCount()).toBe(2);
      expect(tagUpdates()).toEqual([]);
    });

    it("hold the statuses down to the write, so a change landing after the sheet's check is refused too", async () => {
      const order = await placePaidOrder("between");
      // Another administrator's cancellation lands after this request checked the order, before it wrote.
      const first = await applyOrderTransition({
        orderId: order.id,
        status: OrderStatus.CANCELLED,
        note: "First.",
        actorId: admin.id,
      });
      expect(first.ok).toBe(true);
      const second = await applyOrderTransition({
        orderId: order.id,
        status: OrderStatus.CANCELLED,
        note: "Second.",
        actorId: admin.id,
        expectedState: PAID,
      });
      expect(second).toEqual({ ok: false, error: { code: "CONFLICT", message: STALE_ORDER_MESSAGE } });
      const notes = (await eventsBy(order.id, admin.id)).filter((event) => event.type === "note");
      expect(notes).toEqual([{ type: "note", message: "First." }]);
    });

    it("cancel only with a reason, write it to the timeline, and put the stock back", async () => {
      const order = await placePaidOrder("cancel");
      const variantId = fixture.products.plenty.variantIds[0];
      const stockBefore = (await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity;

      const noReason = await takeStep(order.id, "cancel", { reason: "   " });
      expect(noReason).toMatchObject({
        ok: false,
        error: { code: "VALIDATION", fieldErrors: { reason: ["Say why the order is cancelled"] } },
      });
      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.PAID });

      const cancelled = await takeStep(order.id, "cancel", { reason: "Asked to by phone." });
      expect(cancelled).toEqual({
        ok: true,
        data: undefined,
        message: `${order.number} is cancelled. It was a demo payment, so no money moved.`,
      });
      const after = await orderState(order.id);
      expect(after).toMatchObject({ status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.REFUNDED });
      expect(after.cancelledAt).not.toBeNull();
      expect(await eventsBy(order.id, admin.id)).toEqual([
        { type: "status_changed", message: "Order cancelled" },
        { type: "note", message: "Reason for cancelling: Asked to by phone." },
      ]);
      expect((await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity).toBe(stockBefore + 1);
      expect(tagUpdates()).toEqual([CacheTags.orders, ...productTags(fixture.products.plenty.slug)]);
    });

    it("ship through the form, which needs the carrier and records the tracking number", async () => {
      const order = await placePaidOrder("ship");
      const opened = await statusesOf(order.id);
      const blank = await shipForm(order.id, { carrier: " ", trackingNumber: "FF123" }, opened);
      const noCarrier = await asAdmin(() => shipOrderAction(IDLE_FORM_STATE, blank));
      expect(noCarrier).toMatchObject({
        status: "error",
        fieldErrors: { carrier: ["Enter the carrier that takes the parcel"] },
        values: { carrier: " ", trackingNumber: "FF123" },
      });

      const filled = await shipForm(order.id, { carrier: "Fixture Freight", trackingNumber: "FF123" }, opened);
      const shipped = await asAdmin(() => shipOrderAction(IDLE_FORM_STATE, filled));
      expect(shipped).toEqual({ status: "success", message: `${order.number} is with the carrier.` });
      const after = await orderState(order.id);
      expect(after).toMatchObject({
        status: OrderStatus.SHIPPED,
        fulfillmentStatus: FulfillmentStatus.SHIPPED,
        carrier: "Fixture Freight",
        trackingNumber: "FF123",
      });
      expect(after.shippedAt).not.toBeNull();
      expect(await eventsBy(order.id, admin.id)).toEqual([
        { type: "fulfillment", message: "Parcel handed to the carrier" },
        { type: "status_changed", message: "Order shipped" },
        { type: "fulfillment", message: "Tracking number FF123 (Fixture Freight)" },
      ]);
      expect(tagUpdates()).toEqual([CacheTags.orders]);

      // The same form sent again (a second press, another tab) changes nothing on the parcel that left.
      resetCacheCalls();
      const twice = await shipForm(order.id, { carrier: "Other Freight", trackingNumber: "OF999" }, opened);
      const again = await asAdmin(() => shipOrderAction(IDLE_FORM_STATE, twice));
      expect(again).toMatchObject({
        status: "error",
        message: `${order.number} changed after this page was loaded, so nothing was done. Check where it stands now, then try again.`,
        values: { carrier: "Other Freight" },
      });
      expect(await orderState(order.id)).toMatchObject({ carrier: "Fixture Freight", trackingNumber: "FF123" });
      expect(await eventsBy(order.id, admin.id)).toHaveLength(3);
      expect(refreshCount()).toBe(1);
      expect(tagUpdates()).toEqual([]);
    });

    it("refund a delivered order with a reason, keeping the stock as it is", async () => {
      const order = await placePaidOrder("refund");
      const variantId = fixture.products.plenty.variantIds[0];
      const shipping = await shipForm(order.id, { carrier: "Fixture Freight" });
      await asAdmin(() => shipOrderAction(IDLE_FORM_STATE, shipping));
      await takeStep(order.id, "markDelivered");
      const stockBefore = (await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity;
      resetCacheCalls();

      const refunded = await takeStep(order.id, "refund", { reason: "Arrived scratched." });
      expect(refunded).toEqual({
        ok: true,
        data: undefined,
        message: `${order.number} is refunded. It was a demo payment, so no money moved.`,
      });
      expect(await orderState(order.id)).toMatchObject({
        status: OrderStatus.REFUNDED,
        paymentStatus: PaymentStatus.REFUNDED,
        fulfillmentStatus: FulfillmentStatus.DELIVERED,
      });
      const events = await eventsBy(order.id, admin.id);
      expect(events.slice(-2)).toEqual([
        { type: "status_changed", message: "Order refunded" },
        { type: "note", message: "Reason for the refund: Arrived scratched." },
      ]);
      expect((await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity).toBe(stockBefore);
      expect(tagUpdates()).toEqual([CacheTags.orders]);
      expect((await asAdmin(() => getAdminOrderSheet(order.id)))?.actions).toEqual(["markReturned"]);
    });

    it("add an internal note, which names its author on the sheet and only re-renders it", async () => {
      const order = await placePaidOrder("note");
      const empty = await asAdmin(() => addOrderNoteAction(IDLE_FORM_STATE, formData({ orderId: order.id, note: "  " })));
      expect(empty).toMatchObject({ status: "error", fieldErrors: { note: ["Write the note first"] } });

      const added = await asAdmin(() =>
        addOrderNoteAction(IDLE_FORM_STATE, formData({ orderId: order.id, note: "Gift wrap, please." })),
      );
      expect(added).toEqual({ status: "success", message: "Note added to the timeline." });
      expect(refreshCount()).toBe(1);
      expect(tagUpdates()).toEqual([]);

      const sheet = await asAdmin(() => getAdminOrderSheet(order.id));
      expect(sheet?.events[0]).toMatchObject({
        type: "note",
        message: "Gift wrap, please.",
        isNote: true,
        actorName: `${admin.firstName} ${admin.lastName}`,
      });
      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.PAID });
    });
  });

  // ───────────────────────────── The money ─────────────────────────────

  describe("the money", () => {
    const MONEY_BACK_NOTE = "Payment refunded. The order itself was not changed.";

    it("record a settlement made in the dashboard only as the dialog named it: a void is never a refund", async () => {
      const order = await placeStripeOrder("stale-tick", true);
      const shown = await statusesOf(order.id);
      const pending = confirmStep(await asAdmin(() => getAdminOrderSheet(order.id)), "cancel");
      expect(pending.confirm.settlement).toMatchObject({ label: "Already voided in the Stripe dashboard", settledAs: "void" });

      // Stripe reports the payment, as its webhook does, while the cancel dialog is still open.
      const paid = await applyOrderTransition({
        orderId: order.id,
        status: OrderStatus.PAID,
        isPaymentSettledExternally: true,
        payment: { method: "card" },
      });
      expect(paid.ok).toBe(true);

      const fromThePendingSheet = await takeStep(order.id, "cancel", {
        expected: shown,
        reason: "Asked to.",
        settledAs: "void",
      });
      expect(fromThePendingSheet).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
      const withTheVoidTick = await takeStep(order.id, "cancel", { reason: "Asked to.", settledAs: "void" });
      expect(withTheVoidTick).toEqual({
        ok: false,
        error: {
          code: "CONFLICT",
          message: `The payment of ${order.number} changed after this page was loaded, so nothing was recorded. Read what the step does now, then confirm it again.`,
        },
      });
      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.PAID, paymentStatus: PaymentStatus.SUCCEEDED });
      expect(await paymentOf(order.id)).toMatchObject({ status: PaymentStatus.SUCCEEDED });
      expect(await eventsBy(order.id, admin.id)).toEqual([]);
      expect(refreshCount()).toBe(2);

      const paidStep = confirmStep(await asAdmin(() => getAdminOrderSheet(order.id)), "cancel");
      expect(paidStep.confirm.settlement).toMatchObject({
        label: "Already refunded in the Stripe dashboard",
        settledAs: "refund",
      });
      const recorded = await takeStep(order.id, "cancel", { reason: "Refunded by phone.", settledAs: "refund" });
      expect(recorded).toEqual({
        ok: true,
        data: undefined,
        message: `${order.number} is cancelled. The refund is recorded as made in the provider's dashboard.`,
      });
      expect(await paymentOf(order.id)).toMatchObject({ status: PaymentStatus.REFUNDED });
      expect(fakeStripe.refundPayment).not.toHaveBeenCalled();
      expect(fakeStripe.voidPayment).not.toHaveBeenCalled();
    });

    it("do not mark an order paid by hand while the customer can still pay on the provider's page", async () => {
      const order = await placeStripeOrder("open-page", true);
      expect((await asAdmin(() => getAdminOrderSheet(order.id)))?.actions).toEqual(["cancel"]);

      const result = await takeStep(order.id, "markPaid", { reason: "Bank transfer." });
      expect(result).toEqual({
        ok: false,
        error: {
          code: "CONFLICT",
          message:
            "The customer can still pay this order on the payment provider's page, so it cannot be marked as paid by hand. " +
            "The payment is recorded as soon as the provider reports it.",
        },
      });
      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.PENDING, paymentStatus: PaymentStatus.PENDING });
      expect(await paymentOf(order.id)).toMatchObject({ status: PaymentStatus.PENDING });
      expect(await eventsBy(order.id, admin.id)).toEqual([]);
      expect(refreshCount()).toBe(1);
    });

    it("re-render the sheet when the provider refuses, and change nothing", async () => {
      const order = await placeStripeOrder("provider-refuses");
      fakeStripe.refundPayment.mockResolvedValueOnce({ ok: false, reason: "Stripe could not refund this payment." });

      const result = await takeStep(order.id, "cancel", { reason: "Asked to." });
      expect(result).toEqual({ ok: false, error: { code: "PAYMENT_FAILED", message: "Stripe could not refund this payment." } });
      expect(refreshCount()).toBe(1);
      expect(tagUpdates()).toEqual([]);
      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.PAID, paymentStatus: PaymentStatus.SUCCEEDED });
      expect(await paymentOf(order.id)).toMatchObject({ status: PaymentStatus.SUCCEEDED });
      expect(await eventsBy(order.id, admin.id)).toEqual([]);
    });

    it("record a refund the provider made when the order shipped meanwhile, and say the money went back", async () => {
      const order = await placeStripeOrder("refund-race");
      const variantId = fixture.products.plenty.variantIds[0];
      const stockBefore = (await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity;
      providerHook.run = async () => {
        // Another administrator ships the parcel while Stripe is refunding the cancellation.
        const shipped = await applyOrderTransition({
          orderId: order.id,
          fulfillmentStatus: FulfillmentStatus.SHIPPED,
          carrier: "Rival Freight",
        });
        if (!shipped.ok) throw new Error(shipped.error.message);
      };

      const result = await takeStep(order.id, "cancel", { reason: "Asked to." });
      expect(result).toEqual({
        ok: false,
        error: {
          code: "CONFLICT",
          message:
            "The payment was refunded, but the order changed at the same moment, so its status stayed as it was. " +
            "Reload it to see where it stands.",
        },
      });
      expect(fakeStripe.refundPayment).toHaveBeenCalledTimes(1);
      expect(await orderState(order.id)).toMatchObject({
        status: OrderStatus.SHIPPED,
        paymentStatus: PaymentStatus.SUCCEEDED,
        fulfillmentStatus: FulfillmentStatus.SHIPPED,
        cancelledAt: null,
      });
      expect(await paymentOf(order.id)).toMatchObject({ status: PaymentStatus.REFUNDED });
      expect(await eventsBy(order.id, admin.id)).toEqual([{ type: "payment", message: MONEY_BACK_NOTE }]);
      expect((await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity).toBe(stockBefore);
      expect(refreshCount()).toBe(1);
      expect(tagUpdates()).toEqual([]);

      // The sheet now says the money is back, and refunding the order records it without a second refund.
      const refund = confirmStep(await asAdmin(() => getAdminOrderSheet(order.id)), "refund");
      expect(refund.confirm.description).toContain("The payment already went back to the customer, so it is only recorded.");
      expect(refund.confirm.settlement).toBeNull();
      const refunded = await takeStep(order.id, "refund", { reason: "Cancelled too late to stop the parcel." });
      expect(refunded).toEqual({
        ok: true,
        data: undefined,
        message: `${order.number} is refunded. The payment went back to the customer.`,
      });
      expect(fakeStripe.refundPayment).toHaveBeenCalledTimes(1);
      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.REFUNDED, paymentStatus: PaymentStatus.REFUNDED });
    });

    it("record a refund once when the order moved on but still needs it, without asking the provider twice", async () => {
      const order = await placeStripeOrder("same-refund");
      providerHook.run = async () => {
        // Packing starts while the customer's cancellation is refunding: the order still needs that refund.
        const packing = await applyOrderTransition({ orderId: order.id, status: OrderStatus.PROCESSING, actorId: admin.id });
        if (!packing.ok) throw new Error(packing.error.message);
      };

      // As the customer's own cancellation asks for it: no statuses to hold.
      const cancelled = await applyOrderTransition({ orderId: order.id, status: OrderStatus.CANCELLED });
      expect(cancelled).toMatchObject({ ok: true, data: { changed: true } });
      expect(fakeStripe.refundPayment).toHaveBeenCalledTimes(1);
      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.REFUNDED });
      expect(await paymentOf(order.id)).toMatchObject({ status: PaymentStatus.REFUNDED });
    });

    it("record a refund the provider made when the order then cannot be written, and refund once on the next try", async () => {
      const order = await placeStripeOrder("write-fails");
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      let transactions: MockInstance | undefined;
      providerHook.run = async () => {
        // The next transaction is the order's write: it fails as it would behind a writer holding the database.
        transactions = vi.spyOn(db, "$transaction").mockRejectedValueOnce(new Error("SQLITE_BUSY: database is locked"));
      };
      try {
        const failed = await takeStep(order.id, "cancel", { reason: "Asked to." });
        expect(failed).toEqual({
          ok: false,
          error: {
            code: "INTERNAL",
            message:
              "The payment was refunded, but the order could not be updated. Try again in a moment: " +
              "the money does not move twice.",
          },
        });
        expect(logged).toHaveBeenCalledWith(
          "[orders] The order could not be updated after its payment moved.",
          expect.objectContaining({ orderId: order.id }),
        );
      } finally {
        transactions?.mockRestore();
        logged.mockRestore();
      }
      expect(refreshCount()).toBe(1);
      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.PAID, paymentStatus: PaymentStatus.SUCCEEDED });
      expect(await paymentOf(order.id)).toMatchObject({ status: PaymentStatus.REFUNDED });
      expect(await eventsBy(order.id, admin.id)).toEqual([{ type: "payment", message: MONEY_BACK_NOTE }]);

      const again = await takeStep(order.id, "cancel", { reason: "Asked to." });
      expect(again).toEqual({
        ok: true,
        data: undefined,
        message: `${order.number} is cancelled. The payment went back to the customer.`,
      });
      expect(fakeStripe.refundPayment).toHaveBeenCalledTimes(1);
      expect(await orderState(order.id)).toMatchObject({ status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.REFUNDED });
    });
  });

  // ───────────────────────────── Who may do what ─────────────────────────────

  describe("who may do what", () => {
    const ASK = "Ask an Owner or someone who manages staff if you need it.";
    let manager: StaffFixture;
    let warehouse: StaffFixture;
    let support: StaffFixture;
    let viewer: StaffFixture;

    beforeAll(async () => {
      manager = await createStaff("role-manager");
      warehouse = await createStaff("role-warehouse");
      support = await createStaff("role-support");
      viewer = await createStaff("role-viewer");
    });

    /** A step as `account`'s sheet sends it, with the statuses the order is in now. */
    async function stepAs(account: StaffFixture, orderId: string, intent: OrderActionIntent, reason?: string) {
      const expected = await statusesOf(orderId);
      return asAccount(account, () => changeOrderAction({ orderId, intent, expected, reason }));
    }

    function sheetAs(account: { id: string }, orderId: string): Promise<AdminOrderSheet> {
      return asAccount(account, async () => {
        const sheet = await getAdminOrderSheet(orderId);
        if (!sheet) throw new Error("The sheet is missing.");
        return sheet;
      });
    }

    /** A demo order still waiting for its payment: marking it paid captures, cancelling it only voids. */
    async function placeUnpaidOrder(label: string): Promise<{ id: string; number: string }> {
      const order = await placePaidOrder(label);
      await db.payment.updateMany({ where: { orderId: order.id }, data: { status: PaymentStatus.PENDING } });
      await db.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PENDING, paymentStatus: PaymentStatus.PENDING, paidAt: null },
      });
      return order;
    }

    /** Everything a refused step could have touched, to compare before and after. */
    async function footprint(orderId: string) {
      const variantId = fixture.products.plenty.variantIds[0];
      return {
        order: await orderState(orderId),
        payment: await paymentOf(orderId),
        events: await db.orderEvent.count({ where: { orderId } }),
        stock: (await db.inventory.findUniqueOrThrow({ where: { variantId } })).quantity,
      };
    }

    it("show each role only the steps it may take, and say in one line why the others are missing", async () => {
      const paid = await placePaidOrder("roles-paid");
      const unpaid = await placeUnpaidOrder("roles-unpaid");

      const asManager = await sheetAs(manager, paid.id);
      expect(asManager.actions).toEqual(["startPacking", "markPacked", "ship"]);
      expect(asManager.withheldStepsNote).toBe("Your role, Manager, can't refund orders, so that step is not shown.");
      expect(await sheetAs(manager, unpaid.id)).toMatchObject({
        actions: ["cancel"],
        withheldStepsNote: "Your role, Manager, can't mark orders paid, so that step is not shown.",
      });

      const asWarehouse = await sheetAs(warehouse, paid.id);
      expect(asWarehouse.actions).toEqual(["startPacking", "markPacked", "ship"]);
      expect(asWarehouse.withheldStepsNote).toBe(
        "Your role, Warehouse, can't cancel orders or refund orders, so that step is not shown.",
      );
      expect(asWarehouse.carriers.length).toBeGreaterThan(0);

      const asSupport = await sheetAs(support, paid.id);
      expect(asSupport.actions).toEqual([]);
      expect(asSupport.withheldStepsNote).toBe(
        "Your role, Support, can't move orders through fulfilment, cancel orders or refund orders, so those steps are not shown.",
      );
      // Nothing to ship with, so no carriers are read.
      expect(asSupport.carriers).toEqual([]);
      expect(orderSteps(asSupport)).toEqual([]);

      // An order with nothing left to do holds nothing back.
      await takeStep(unpaid.id, "cancel", { reason: "Never paid." });
      expect(await sheetAs(viewer, unpaid.id)).toMatchObject({ actions: [], withheldStepsNote: null });
    });

    it("let a Manager cancel an unpaid order, but not a captured one, whose cancellation is a refund", async () => {
      const unpaid = await placeUnpaidOrder("manager-unpaid");
      const captured = await placeStripeOrder("manager-captured");

      expect(await stepAs(manager, unpaid.id, "markPaid", "Bank transfer.")).toEqual({
        ok: false,
        error: { code: "FORBIDDEN", message: `Your role, Manager, can't mark orders paid. ${ASK}` },
      });
      expect(await orderState(unpaid.id)).toMatchObject({ status: OrderStatus.PENDING, paymentStatus: PaymentStatus.PENDING });

      expect(await stepAs(manager, unpaid.id, "cancel", "Never paid.")).toEqual({
        ok: true,
        data: undefined,
        message: `${unpaid.number} is cancelled. Nothing had been charged.`,
      });
      expect(await orderState(unpaid.id)).toMatchObject({ status: OrderStatus.CANCELLED });
      expect(await eventsBy(unpaid.id, manager.id)).toContainEqual({ type: "note", message: "Reason for cancelling: Never paid." });
      // Taken after the cancellation above, which put its unit back on the shelf.
      const capturedBefore = await footprint(captured.id);
      resetCacheCalls();

      expect(await stepAs(manager, captured.id, "cancel", "Asked to.")).toEqual({
        ok: false,
        error: { code: "FORBIDDEN", message: `Your role, Manager, can't refund orders. ${ASK}` },
      });
      expect(await footprint(captured.id)).toEqual(capturedBefore);
      expect(fakeStripe.refundPayment).not.toHaveBeenCalled();
      expect(await eventsBy(captured.id, manager.id)).toEqual([]);
      expect(tagUpdates()).toEqual([]);
      expect(refreshCount()).toBe(1);
    });

    it("let Warehouse move the parcel, and never cancel, refund or mark an order paid", async () => {
      const order = await placePaidOrder("warehouse");
      const unpaid = await placeUnpaidOrder("warehouse-unpaid");

      expect(await stepAs(warehouse, order.id, "startPacking")).toMatchObject({ ok: true });
      const shipping = await shipForm(order.id, { carrier: "Fixture Freight", trackingNumber: "WH1" });
      expect(await asAccount(warehouse, () => shipOrderAction(IDLE_FORM_STATE, shipping))).toMatchObject({ status: "success" });
      expect(await stepAs(warehouse, order.id, "markDelivered")).toMatchObject({ ok: true });
      expect((await sheetAs(warehouse, order.id)).actions).toEqual(["markReturned"]);

      const delivered = await footprint(order.id);
      const waiting = await footprint(unpaid.id);
      resetCacheCalls();
      expect(await stepAs(warehouse, order.id, "refund", "Arrived scratched.")).toEqual({
        ok: false,
        error: { code: "FORBIDDEN", message: `Your role, Warehouse, can't refund orders. ${ASK}` },
      });
      expectForbidden(await stepAs(warehouse, unpaid.id, "cancel", "Asked to."));
      expectForbidden(await stepAs(warehouse, unpaid.id, "markPaid", "Bank transfer."));
      expect(await footprint(order.id)).toEqual(delivered);
      expect(await footprint(unpaid.id)).toEqual(waiting);
      expect(tagUpdates()).toEqual([]);
      expect(refreshCount()).toBe(3);
    });

    it("need both keys to cancel a captured payment, and one for an unpaid order", async () => {
      const captured = await placeStripeOrder("both-keys");
      const before = await footprint(captured.id);
      const refundOnly = await createStaff(["orders.refund"]);
      const cancelOnly = await createStaff(["orders.cancel"]);
      const both = await createStaff(exactly({ allOf: ["orders.cancel", "orders.refund"] }));

      expect(await stepAs(refundOnly, captured.id, "cancel", "Asked to.")).toMatchObject({
        ok: false,
        error: { code: "FORBIDDEN", message: expect.stringContaining("can't cancel orders.") },
      });
      expect(await stepAs(cancelOnly, captured.id, "cancel", "Asked to.")).toMatchObject({
        ok: false,
        error: { code: "FORBIDDEN", message: expect.stringContaining("can't refund orders.") },
      });
      expect(await footprint(captured.id)).toEqual(before);
      expect(fakeStripe.refundPayment).not.toHaveBeenCalled();

      expect((await sheetAs(both, captured.id)).actions).toEqual(["cancel"]);
      expect(await stepAs(both, captured.id, "cancel", "Asked to.")).toEqual({
        ok: true,
        data: undefined,
        message: `${captured.number} is cancelled. The payment went back to the customer.`,
      });
      expect(fakeStripe.refundPayment).toHaveBeenCalledTimes(1);

      const unpaid = await placeUnpaidOrder("cancel-only");
      expect((await sheetAs(cancelOnly, unpaid.id)).actions).toEqual(["cancel"]);
      expect(await stepAs(cancelOnly, unpaid.id, "cancel", "Never paid.")).toMatchObject({ ok: true });
    });

    it("let Support read the sheet and add notes, and refuse it every step", async () => {
      const order = await placePaidOrder("support");
      const before = await footprint(order.id);

      expect(await stepAs(support, order.id, "startPacking")).toEqual({
        ok: false,
        error: {
          code: "FORBIDDEN",
          message: `Your role, Support, can't move orders through fulfilment, mark orders paid, cancel orders or refund orders. ${ASK}`,
        },
      });
      expect(await footprint(order.id)).toEqual(before);

      const note = formData({ orderId: order.id, note: "Called about the delivery date." });
      expect(await asAccount(support, () => addOrderNoteAction(IDLE_FORM_STATE, note))).toMatchObject({ status: "success" });
      expect(await eventsBy(order.id, support.id)).toEqual([{ type: "note", message: "Called about the delivery date." }]);
    });

    it("show the note form, product links and the account link only with their keys", async () => {
      const customer = await fixture.createCustomer("roles-account");
      const colleague = await createStaff(["orders.view"]);
      const customerOrder = await placePaidOrder("customer-account");
      const staffOrder = await placePaidOrder("staff-account");
      await db.order.update({ where: { id: customerOrder.id }, data: { userId: customer.id } });
      await db.order.update({ where: { id: staffOrder.id }, data: { userId: colleague.id } });
      const customersOnly = await createStaff(["orders.view", "customers.view"]);
      const usersOnly = await createStaff(["orders.view", "users.view"]);

      expect((await sheetAs(viewer, customerOrder.id)).allowed).toEqual({
        addNote: false,
        openProducts: true,
        openAccount: "customer",
      });
      expect((await sheetAs(support, customerOrder.id)).allowed).toEqual({
        addNote: true,
        openProducts: false,
        openAccount: "customer",
      });
      expect((await sheetAs(customersOnly, customerOrder.id)).allowed.openAccount).toBe("customer");
      // A staff account is not a customer: it opens in Users, for those who may see accounts.
      expect((await sheetAs(customersOnly, staffOrder.id)).allowed.openAccount).toBeNull();
      expect((await sheetAs(usersOnly, staffOrder.id)).allowed.openAccount).toBe("staff");
      expect((await sheetAs(usersOnly, customerOrder.id)).allowed.openAccount).toBeNull();
      expect((await asAdmin(() => getAdminOrderSheet(staffOrder.id)))?.allowed.openAccount).toBe("staff");

      const before = await footprint(customerOrder.id);
      const note = formData({ orderId: customerOrder.id, note: "Only looking." });
      expectForbidden(await asAccount(viewer, () => addOrderNoteAction(IDLE_FORM_STATE, note)));
      expect(await footprint(customerOrder.id)).toEqual(before);
    });
  });
});
