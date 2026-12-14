import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { randomBytes } from "node:crypto";

import {
  createCouponAction,
  deleteCouponAction,
  disableCouponAction,
  updateCouponAction,
} from "@/actions/admin/coupons";
import { DiscountType, OrderStatus } from "@/generated/prisma/enums";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  COUPON_FIELDS,
  COUPON_LIST,
  NEW_COUPON_VALUES,
  type CouponFieldName,
  type CouponState,
} from "@/lib/validation/admin/coupons";
import { getAdminCoupon, listAdminCoupons } from "@/server/admin";
import { IDLE_FORM_STATE, type FormState } from "@/types/action";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { CookieJar, runInRequest } from "./support/request-context";
import { grantOwner } from "./support/staff";

/**
 * The admin's coupons: the list (states judged against a fixed clock, kinds, search, sorts), one
 * coupon with what it has given, and the actions with the rules the form and the service keep (admins
 * only, unique codes, value bounds per kind, dates and limits, no limit below the uses made, a used
 * coupon disabled but never deleted). Every code starts with this run's prefix, and every list query
 * searches for it, so the seeded coupons neither show up nor change.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";
const REDIRECT_TO_COUPON = /^NEXT_REDIRECT;(push|replace);\/admin\/coupons\/(c[a-z0-9]+);307;/;
/** Well-formed, but no row has it. */
const UNKNOWN_ID = "cpeopleunknowncoupon000000";
const MALFORMED_ID = "../../etc/passwd";
/** The list's clock: every state below is judged at this moment. */
const NOW = new Date("2026-12-10T12:00:00.000Z");
const ADDRESS = {
  firstName: "Test",
  lastName: "Coupon",
  line1: "Vesterbrogade 10",
  city: "Copenhagen",
  postalCode: "1620",
  country: "DK",
};

/** The coupon form as posted: the new-coupon defaults with these fields changed. */
function couponForm(fields: Partial<Record<CouponFieldName, string>>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...NEW_COUPON_VALUES, ...fields })) {
    // An unchecked switch is not posted at all.
    if (name === COUPON_FIELDS.isActive && value !== "on") continue;
    form.set(name, value);
  }
  return form;
}

function fieldErrorsOf(state: FormState): Record<string, string[]> {
  return state.fieldErrors ?? {};
}

describe.skipIf(!hasSeededDatabase)("admin coupons", () => {
  const run = randomBytes(3).toString("hex").toUpperCase();
  const prefix = `IP${run}`;
  const domain = `itest-people-coupons-${run.toLowerCase()}.example`;
  const adminJar = new CookieJar();
  const customerJar = new CookieJar();

  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  const asCustomer = <T>(work: () => Promise<T>) => runInRequest(customerJar, work);
  const signedOut = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);
  const code = (suffix: string) => `${prefix}${suffix}`;
  const list = (params: Record<string, string> = {}) =>
    asAdmin(() => listAdminCoupons(COUPON_LIST.parse({ q: prefix, ...params }), NOW));
  const codes = async (params: Record<string, string> = {}) => (await list(params)).items.map((row) => row.code);

  /** Creates through the action and returns the new coupon's id, read from the redirect to its page. */
  async function createThroughAction(fields: Partial<Record<CouponFieldName, string>>): Promise<string> {
    try {
      const state = await asAdmin(() => createCouponAction(IDLE_FORM_STATE, couponForm(fields)));
      throw new Error(`Expected a redirect to the new coupon, got ${JSON.stringify(state)}`);
    } catch (error) {
      const digest = (error as { digest?: unknown }).digest;
      const id = typeof digest === "string" ? REDIRECT_TO_COUPON.exec(digest)?.[2] : undefined;
      if (!id) throw error;
      return id;
    }
  }

  async function createOrder(couponId: string, label: string, status: OrderStatus, discountTotal: number, placedAt: Date) {
    await db.order.create({
      data: {
        number: `IT-${run}-${label}`,
        email: `order-${label.toLowerCase()}@${domain}`,
        status,
        subtotal: 20_000,
        discountTotal,
        shippingTotal: 0,
        taxTotal: 0,
        grandTotal: 20_000 - discountTotal,
        couponId,
        couponCode: code(label),
        shippingMethodName: "Ground",
        shippingAddress: ADDRESS,
        billingAddress: ADDRESS,
        placedAt,
      },
    });
  }

  beforeAll(async () => {
    const [admin, customer] = await Promise.all(
      ["Owner", "Customer"].map((label) =>
        db.user.create({
          data: {
            email: `${label.toLowerCase()}@${domain}`,
            passwordHash: "not-a-real-hash",
            firstName: "Test",
            lastName: label,
          },
          select: { id: true },
        }),
      ),
    );
    await grantOwner(admin.id);
    await runInRequest(adminJar, () => createSession(admin.id));
    await runInRequest(customerJar, () => createSession(customer.id));
  });

  afterAll(async () => {
    await db.order.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await db.coupon.deleteMany({ where: { code: { startsWith: prefix } } });
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  describe("the list", () => {
    const states: Record<CouponState, string> = {
      active: code("ACTIVE"),
      scheduled: code("SCHEDULED"),
      expired: code("EXPIRED"),
      disabled: code("DISABLED"),
      "used-up": code("USEDUP"),
    };

    beforeAll(async () => {
      const day = (offset: number) => new Date(NOW.getTime() + offset * DAY_MS);
      await db.coupon.createMany({
        data: [
          { code: states.active, type: DiscountType.PERCENTAGE, value: 10, usageLimit: 5, usageCount: 4, createdAt: day(-5) },
          { code: states.scheduled, type: DiscountType.FIXED_AMOUNT, value: 2_500, startsAt: day(1), createdAt: day(-4) },
          { code: states.expired, type: DiscountType.PERCENTAGE, value: 15, expiresAt: day(-1), usageCount: 9, createdAt: day(-3) },
          { code: states.disabled, type: DiscountType.FREE_SHIPPING, value: 0, isActive: false, createdAt: day(-2) },
          { code: states["used-up"], type: DiscountType.PERCENTAGE, value: 25, usageLimit: 2, usageCount: 2, createdAt: day(-1) },
        ],
      });
    });

    it("judges each coupon's state at the request's clock, in the filter and in the row", async () => {
      for (const [state, stateCode] of Object.entries(states)) {
        const result = await list({ state });
        expect(result.items.map((row) => [row.code, row.state])).toEqual([[stateCode, state]]);
      }
    });

    it("filters by kind and searches codes the way the cart reads them", async () => {
      expect(await codes({ type: DiscountType.FREE_SHIPPING })).toEqual([states.disabled]);
      expect(await codes({ q: ` ${code("used").toLowerCase()} ` })).toEqual([states["used-up"]]);
    });

    it("sorts newest first by default, and by code and uses", async () => {
      expect(await codes()).toEqual([states["used-up"], states.disabled, states.expired, states.scheduled, states.active]);
      expect(await codes({ sort: "code" })).toEqual([...Object.values(states)].sort());
      expect(await codes({ sort: "uses" })).toEqual([
        states.expired,
        states.active,
        states["used-up"],
        states.disabled,
        states.scheduled,
      ]);
    });

    it("is for admins only", async () => {
      const query = COUPON_LIST.parse({ q: prefix });
      await expect(asCustomer(() => listAdminCoupons(query))).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
      await expect(signedOut(() => listAdminCoupons(query))).rejects.toMatchObject({
        digest: expect.stringMatching(/^NEXT_REDIRECT;/),
      });
    });
  });

  describe("creating", () => {
    it("stores a checked coupon: the code in capitals, amounts in cents, whole UTC days", async () => {
      const id = await createThroughAction({
        code: `  ${code("new").toLowerCase()} `,
        description: "  Twenty off  ",
        "discount.type": DiscountType.FIXED_AMOUNT,
        "discount.value": "$20",
        "discount.maxDiscount": "99",
        minSubtotal: "150.50",
        "window.startsOn": "2027-01-05",
        "window.endsOn": "2027-01-31",
        "limits.usageLimit": "100",
        "limits.perCustomerLimit": "1",
        isActive: "",
      });
      const stored = await db.coupon.findUniqueOrThrow({ where: { id } });
      expect(stored).toMatchObject({
        code: code("NEW"),
        description: "Twenty off",
        type: DiscountType.FIXED_AMOUNT,
        value: 2_000,
        // A cap only bounds a percentage: it is not kept for a fixed amount.
        maxDiscount: null,
        minSubtotal: 15_050,
        startsAt: new Date("2027-01-05T00:00:00.000Z"),
        expiresAt: new Date("2027-01-31T23:59:59.999Z"),
        usageLimit: 100,
        perCustomerLimit: 1,
        usageCount: 0,
        isActive: false,
      });
    });

    it("refuses a code that is taken, whatever its case", async () => {
      await createThroughAction({ code: code("TAKEN"), "discount.value": "10" });
      const state = await asAdmin(() =>
        createCouponAction(IDLE_FORM_STATE, couponForm({ code: code("taken").toLowerCase(), "discount.value": "20" })),
      );
      expect(state).toMatchObject({ status: "error", values: { code: code("taken").toLowerCase() } });
      expect(fieldErrorsOf(state)[COUPON_FIELDS.code]).toEqual(["Another coupon already uses this code"]);
      expect(await db.coupon.count({ where: { code: code("TAKEN") } })).toBe(1);
    });

    it("keeps each kind's value within its bounds", async () => {
      const valueError = async (type: string, value: string, extra: Partial<Record<CouponFieldName, string>> = {}) => {
        const form = couponForm({ code: code("BOUNDS"), "discount.type": type, "discount.value": value, ...extra });
        const state = await asAdmin(() => createCouponAction(IDLE_FORM_STATE, form));
        return fieldErrorsOf(state);
      };
      const percent = "Enter a whole number from 1 to 100";
      expect((await valueError(DiscountType.PERCENTAGE, ""))[COUPON_FIELDS.value]).toEqual(["Enter the percent off"]);
      for (const value of ["0", "101", "12.5", "-5", "ten"]) {
        expect((await valueError(DiscountType.PERCENTAGE, value))[COUPON_FIELDS.value]).toEqual([percent]);
      }
      expect((await valueError(DiscountType.PERCENTAGE, "20", { "discount.maxDiscount": "0" }))[COUPON_FIELDS.maxDiscount]).toEqual([
        "Enter more than $0",
      ]);

      expect((await valueError(DiscountType.FIXED_AMOUNT, ""))[COUPON_FIELDS.value]).toEqual(["Enter the amount off"]);
      expect((await valueError(DiscountType.FIXED_AMOUNT, "0"))[COUPON_FIELDS.value]).toEqual(["Enter more than $0"]);
      expect((await valueError(DiscountType.FIXED_AMOUNT, "10000.01"))[COUPON_FIELDS.value]).toEqual(["Enter at most $10,000"]);
      expect((await valueError(DiscountType.FIXED_AMOUNT, "24.505"))[COUPON_FIELDS.value]).toEqual([
        "Enter an amount like 25 or 24.50",
      ]);
      expect((await valueError("HALF_OFF", "50"))[COUPON_FIELDS.type]).toEqual(["Choose a kind of discount"]);
      expect(await db.coupon.count({ where: { code: code("BOUNDS") } })).toBe(0);

      // The extremes are in, and free shipping ignores whatever value was left in the form.
      const hundred = await createThroughAction({ code: code("HUNDRED"), "discount.value": "100" });
      expect(await db.coupon.findUniqueOrThrow({ where: { id: hundred }, select: { value: true } })).toEqual({ value: 100 });
      const ship = await createThroughAction({
        code: code("SHIP"),
        "discount.type": DiscountType.FREE_SHIPPING,
        "discount.value": "abc",
        "discount.maxDiscount": "abc",
      });
      expect(await db.coupon.findUniqueOrThrow({ where: { id: ship }, select: { value: true, maxDiscount: true } })).toEqual({
        value: 0,
        maxDiscount: null,
      });
    });

    it("checks the days and the limits together with the rest", async () => {
      const state = await asAdmin(() =>
        createCouponAction(
          IDLE_FORM_STATE,
          couponForm({
            code: "x",
            "discount.value": "0",
            "window.startsOn": "2027-02-10",
            "window.endsOn": "2027-02-01",
            "limits.usageLimit": "3",
            "limits.perCustomerLimit": "4",
          }),
        ),
      );
      expect(fieldErrorsOf(state)).toEqual({
        [COUPON_FIELDS.code]: ["Use at least 3 characters"],
        [COUPON_FIELDS.value]: ["Enter a whole number from 1 to 100"],
        [COUPON_FIELDS.endsOn]: ["End on or after the start date"],
        [COUPON_FIELDS.perCustomerLimit]: ["Keep it at or under the total uses"],
      });

      const bad = await asAdmin(() =>
        createCouponAction(
          IDLE_FORM_STATE,
          couponForm({
            code: code("DAYS"),
            "discount.value": "10",
            "window.startsOn": "2027-02-30",
            "limits.usageLimit": "0",
            "limits.perCustomerLimit": "1.5",
          }),
        ),
      );
      expect(fieldErrorsOf(bad)).toEqual({
        [COUPON_FIELDS.startsOn]: ["Enter a date like 2027-01-31"],
        [COUPON_FIELDS.usageLimit]: ["Enter 1 or more, or leave it empty"],
        [COUPON_FIELDS.perCustomerLimit]: ["Enter a whole number, or leave it empty"],
      });
    });

    it("is for admins only", async () => {
      const form = couponForm({ code: code("GATE"), "discount.value": "10" });
      await expect(asCustomer(() => createCouponAction(IDLE_FORM_STATE, form))).rejects.toMatchObject({
        digest: NOT_FOUND_DIGEST,
      });
      await expect(signedOut(() => createCouponAction(IDLE_FORM_STATE, form))).rejects.toMatchObject({
        digest: expect.stringMatching(/^NEXT_REDIRECT;/),
      });
      expect(await db.coupon.count({ where: { code: code("GATE") } })).toBe(0);
    });
  });

  describe("changing, disabling and deleting", () => {
    it("saves a change, keeps a day's stored moment, and re-renders the page", async () => {
      const id = await createThroughAction({ code: code("EDIT"), "discount.value": "10", "window.startsOn": "2027-03-01" });
      // A start stored mid-day (as older data may be) stays as it is while its day does not change.
      await db.coupon.update({ where: { id }, data: { startsAt: new Date("2027-03-01T09:30:00.000Z") } });

      const state = await asAdmin(() =>
        updateCouponAction(
          id,
          IDLE_FORM_STATE,
          couponForm({ code: code("EDIT"), "discount.value": "12", "window.startsOn": "2027-03-01", "window.endsOn": "2027-03-31" }),
        ),
      );
      expect(state).toEqual({ status: "success", message: `${code("EDIT")} is saved.` });
      expect(await db.coupon.findUniqueOrThrow({ where: { id }, select: { value: true, startsAt: true, expiresAt: true } })).toEqual({
        value: 12,
        startsAt: new Date("2027-03-01T09:30:00.000Z"),
        expiresAt: new Date("2027-03-31T23:59:59.999Z"),
      });
      expect(cacheCalls.filter((call) => call.fn === "refresh")).toHaveLength(1);
    });

    it("refuses another coupon's code and a total below the uses made", async () => {
      const id = await createThroughAction({ code: code("RENAME"), "discount.value": "10" });
      await createThroughAction({ code: code("OTHER"), "discount.value": "10" });

      const taken = await asAdmin(() =>
        updateCouponAction(id, IDLE_FORM_STATE, couponForm({ code: code("other"), "discount.value": "10" })),
      );
      expect(fieldErrorsOf(taken)[COUPON_FIELDS.code]).toEqual(["Another coupon already uses this code"]);

      await db.coupon.update({ where: { id }, data: { usageCount: 3 } });
      const below = await asAdmin(() =>
        updateCouponAction(id, IDLE_FORM_STATE, couponForm({ code: code("RENAME"), "discount.value": "10", "limits.usageLimit": "2" })),
      );
      expect(fieldErrorsOf(below)[COUPON_FIELDS.usageLimit]).toEqual(["It has been used 3 times: enter 3 or more, or leave it empty"]);
      expect(await db.coupon.findUniqueOrThrow({ where: { id }, select: { usageLimit: true, usageCount: true } })).toEqual({
        usageLimit: null,
        usageCount: 3,
      });
      expect(cacheCalls.filter((call) => call.fn === "refresh")).toEqual([]);

      const unknown = await asAdmin(() => updateCouponAction(UNKNOWN_ID, IDLE_FORM_STATE, couponForm({ code: code("X1"), "discount.value": "10" })));
      expect(unknown).toMatchObject({ status: "error", message: "This coupon no longer exists." });
    });

    it("disables a coupon, and deletes one no order has used", async () => {
      const id = await createThroughAction({ code: code("GONE"), "discount.value": "10" });

      const disabled = await asAdmin(() => disableCouponAction(id));
      expect(disabled).toMatchObject({ ok: true, data: { id, code: code("GONE") } });
      expect(await db.coupon.findUniqueOrThrow({ where: { id }, select: { isActive: true } })).toEqual({ isActive: false });

      const deleted = await asAdmin(() => deleteCouponAction(id));
      expect(deleted).toEqual({ ok: true, data: { id, code: code("GONE") }, message: `${code("GONE")} is deleted.` });
      expect(await db.coupon.count({ where: { id } })).toBe(0);
      expect(cacheCalls.filter((call) => call.fn === "refresh")).toHaveLength(2);

      expect(await asAdmin(() => deleteCouponAction(id))).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      expect(await asAdmin(() => disableCouponAction(MALFORMED_ID))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    });

    it("keeps a coupon orders have used, cancelled ones included, and counts what it gave", async () => {
      const id = await createThroughAction({ code: code("USED"), "discount.value": "10" });
      await createOrder(id, "USEDPAID", OrderStatus.PAID, 1_000, new Date(NOW.getTime() - 3 * DAY_MS));
      await createOrder(id, "USEDCANCELLED", OrderStatus.CANCELLED, 500, new Date(NOW.getTime() - DAY_MS));

      const refused = await asAdmin(() => deleteCouponAction(id));
      expect(refused).toEqual({
        ok: false,
        error: { code: "CONFLICT", message: `${code("USED")} is on 2 orders, so it stays for their records. Disable it instead.` },
      });
      expect(await db.coupon.count({ where: { id } })).toBe(1);
      expect(cacheCalls.filter((call) => call.fn === "refresh")).toEqual([]);

      const coupon = await asAdmin(() => getAdminCoupon(id, NOW));
      expect(coupon?.usage).toEqual({
        orderCount: 2,
        // The cancelled order gave its use back, and its discount with it.
        discountGiven: 1_000,
        lastUsedAt: new Date(NOW.getTime() - DAY_MS).toISOString(),
      });
      expect(await asAdmin(() => getAdminCoupon(UNKNOWN_ID))).toBeNull();
    });

    it("is for admins only", async () => {
      const id = await createThroughAction({ code: code("GUARD"), "discount.value": "10" });
      const form = couponForm({ code: code("GUARD"), "discount.value": "50" });
      for (const attempt of [
        () => updateCouponAction(id, IDLE_FORM_STATE, form),
        () => disableCouponAction(id),
        () => deleteCouponAction(id),
        () => getAdminCoupon(id),
      ]) {
        await expect(asCustomer<unknown>(attempt)).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
      }
      expect(await db.coupon.findUniqueOrThrow({ where: { id }, select: { value: true, isActive: true } })).toEqual({
        value: 10,
        isActive: true,
      });
    });
  });
});
