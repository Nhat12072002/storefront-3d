/**
 * The admin's coupons area: the URL state of the coupon list, where a coupon stands today, and the
 * coupon form (its field names, rules and defaults). Pure, so the pages, the form, the actions and
 * the service read and check a coupon the same way, and the same way checkout does: codes pass the
 * cart's own code schema, and the state follows the order in which evaluateCoupon refuses a code.
 *
 * Dates are whole days in UTC, like every date the store prints. A coupon works from the start of
 * its first day (startsAt, inclusive) to the end of its last day (expiresAt = 23:59:59.999 UTC,
 * exclusive), which is how the seeded codes are stored.
 */
import { z } from "zod";

import { formatCount } from "@/components/admin/kit/format";
import { defineAdminList } from "@/components/admin/kit/list-query";
import { routes } from "@/config/routes";
import { DiscountType } from "@/generated/prisma/enums";
import { centsToDecimalString, formatMoney, parseMoneyInput, type Money } from "@/lib/money";
import { isFormChecked, readFormText } from "@/lib/validation/account";
import { couponCodeSchema } from "@/lib/validation/cart";
import { isValidEntityId } from "@/lib/validation/review";

// ───────────────────────────── State ─────────────────────────────

/** Where a coupon stands, in the order the list's filter offers them. */
export const COUPON_STATES = ["active", "scheduled", "expired", "disabled", "used-up"] as const;
export type CouponState = (typeof COUPON_STATES)[number];

export interface CouponStateFacts {
  isActive: boolean;
  startsAt: Date | null;
  expiresAt: Date | null;
  usageLimit: number | null;
  usageCount: number;
}

/**
 * Where a coupon stands at `now`, judged in the order evaluateCoupon (src/domain/coupons.ts) refuses
 * a code: switched off, not started, ended, out of uses. The badge names the reason the cart gives.
 */
export function couponStateAt(coupon: CouponStateFacts, now: Date): CouponState {
  if (!coupon.isActive) return "disabled";
  if (coupon.startsAt && now < coupon.startsAt) return "scheduled";
  if (coupon.expiresAt && now >= coupon.expiresAt) return "expired";
  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) return "used-up";
  return "active";
}

// ───────────────────────────── List ─────────────────────────────

/** Newest codes first. The state filter is evaluated in the database against the clock of the request. */
export const COUPON_LIST = defineAdminList({
  path: routes.adminCoupons(),
  sorts: { created: "desc", code: "asc", uses: "desc" },
  defaultSort: "created",
  filters: {
    state: z.enum(COUPON_STATES),
    type: z.enum(DiscountType),
  },
});
export type CouponListQuery = ReturnType<typeof COUPON_LIST.parse>;
export type CouponSort = CouponListQuery["sort"];

/** A coupon id from a client: the shape of a cuid, so junk never reaches a query. */
export const couponIdSchema = z.string().trim().refine(isValidEntityId, "This coupon does not exist.");

// ───────────────────────────── Days ─────────────────────────────

const DATE_INPUT_LENGTH = 10;
const DATE_INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** "2027-01-31" → the first moment of that day in UTC. */
export function startOfDayUtc(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

/** "2027-01-31" → the last moment of that day in UTC: the exclusive end that still lets the day count. */
export function endOfDayUtc(day: string): Date {
  return new Date(`${day}T23:59:59.999Z`);
}

/** A moment → the UTC day a date input shows ("2027-01-31"). */
export function toDateInputValue(date: Date): string {
  return date.toISOString().slice(0, DATE_INPUT_LENGTH);
}

/** The last day a coupon works: its end is exclusive, so the day of the moment just before it. */
export function lastValidDay(expiresAt: Date): Date {
  return new Date(expiresAt.getTime() - 1);
}

// ───────────────────────────── Form ─────────────────────────────

/**
 * The form's field names. The discount, its window and its limits are groups: each group checks its
 * own fields together (a cap only for a percentage, an end after the start), even while another
 * part of the form is still wrong, and its errors come back under these dotted names.
 */
export const COUPON_FIELDS = {
  code: "code",
  description: "description",
  type: "discount.type",
  value: "discount.value",
  maxDiscount: "discount.maxDiscount",
  minSubtotal: "minSubtotal",
  startsOn: "window.startsOn",
  endsOn: "window.endsOn",
  usageLimit: "limits.usageLimit",
  perCustomerLimit: "limits.perCustomerLimit",
  isActive: "isActive",
} as const;
export type CouponFieldName = (typeof COUPON_FIELDS)[keyof typeof COUPON_FIELDS];

/** What the form's fields hold, as text, by field name: the defaults, and what a refused attempt echoes. */
export type CouponFormValues = Record<CouponFieldName, string>;

export const COUPON_CODE_MIN_LENGTH = 3;
export const COUPON_DESCRIPTION_MAX_LENGTH = 120;
const PERCENT_MIN = 1;
const PERCENT_MAX = 100;
/** $10,000: a fixed discount or a cap beyond it is a typo. */
export const DISCOUNT_AMOUNT_MAX: Money = 1_000_000;
/** $100,000. */
export const MIN_SUBTOTAL_MAX: Money = 10_000_000;
export const USAGE_LIMIT_MAX = 1_000_000;
export const PER_CUSTOMER_LIMIT_MAX = 1_000;
const CENTS_PER_UNIT = 100;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const AMOUNT_FORMAT_MESSAGE = "Enter an amount like 25 or 24.50";

type FieldResult<T> = { ok: true; value: T } | { ok: false; message: string };

function accept<T>(value: T): FieldResult<T> {
  return { ok: true, value };
}

function refuse<T>(message: string): FieldResult<T> {
  return { ok: false, message };
}

interface AmountRange {
  /** 1 cent for a discount or a cap; 0 for a minimum subtotal. */
  min: Money;
  max: Money;
}

const DISCOUNT_RANGE: AmountRange = { min: 1, max: DISCOUNT_AMOUNT_MAX };
const MIN_SUBTOTAL_RANGE: AmountRange = { min: 0, max: MIN_SUBTOTAL_MAX };

/** An amount typed in the store currency ("24.50", "$1,200") → cents within the range. */
function readAmount(raw: string, range: AmountRange): FieldResult<Money> {
  const cents = parseMoneyInput(raw);
  if (cents === null) return refuse(AMOUNT_FORMAT_MESSAGE);
  if (cents < range.min) return refuse(`Enter more than ${formatMoney(0)}`);
  if (cents > range.max) return refuse(`Enter at most ${formatMoney(range.max)}`);
  return accept(cents);
}

function readOptionalAmount(raw: string, range: AmountRange): FieldResult<Money | null> {
  return raw === "" ? accept(null) : readAmount(raw, range);
}

function readPercent(raw: string): FieldResult<number> {
  const message = `Enter a whole number from ${PERCENT_MIN} to ${PERCENT_MAX}`;
  if (raw === "") return refuse("Enter the percent off");
  if (!WHOLE_NUMBER_PATTERN.test(raw)) return refuse(message);
  const percent = Number(raw);
  return percent >= PERCENT_MIN && percent <= PERCENT_MAX ? accept(percent) : refuse(message);
}

/** The stored value: whole percent, cents, or 0 for free shipping (which takes no value). */
function readDiscountValue(type: DiscountType, raw: string): FieldResult<number> {
  if (type === DiscountType.FREE_SHIPPING) return accept(0);
  if (type === DiscountType.PERCENTAGE) return readPercent(raw);
  return raw === "" ? refuse("Enter the amount off") : readAmount(raw, DISCOUNT_RANGE);
}

function readCount(raw: string, max: number): FieldResult<number | null> {
  if (raw === "") return accept(null);
  if (!WHOLE_NUMBER_PATTERN.test(raw)) return refuse("Enter a whole number, or leave it empty");
  const count = Number(raw);
  if (count < 1) return refuse("Enter 1 or more, or leave it empty");
  return count <= max ? accept(count) : refuse(`Enter at most ${formatCount(max)}`);
}

function readDay(raw: string): FieldResult<string | null> {
  if (raw === "") return accept(null);
  const day = startOfDayUtc(raw);
  const isRealDay = DATE_INPUT_PATTERN.test(raw) && !Number.isNaN(day.getTime()) && toDateInputValue(day) === raw;
  return isRealDay ? accept(raw) : refuse("Enter a date like 2027-01-31");
}

/** A text field read by one of the readers above: its message lands on the field itself. */
function textField<T>(read: (raw: string) => FieldResult<T>) {
  return z
    .string()
    .trim()
    .transform((raw, context) => {
      const result = read(raw);
      if (result.ok) return result.value;
      context.addIssue({ code: "custom", message: result.message });
      return z.NEVER;
    });
}

/** Codes pass the cart's own schema (trimmed, uppercased, the characters a shopper can type), plus a floor. */
const codeSchema = couponCodeSchema.pipe(
  z.string().min(COUPON_CODE_MIN_LENGTH, `Use at least ${COUPON_CODE_MIN_LENGTH} characters`),
);

const discountSchema = z
  .object({
    // Posted as text: the input type says so, and the enum decides what the text may be.
    type: z.string().pipe(z.enum(DiscountType, "Choose a kind of discount")),
    value: z.string().trim(),
    maxDiscount: z.string().trim(),
  })
  .transform((discount, context) => {
    const value = readDiscountValue(discount.type, discount.value);
    // The cap only bounds a percentage: for the other kinds it is ignored and stored empty.
    const maxDiscount =
      discount.type === DiscountType.PERCENTAGE ? readOptionalAmount(discount.maxDiscount, DISCOUNT_RANGE) : accept(null);
    if (!value.ok) context.addIssue({ code: "custom", path: ["value"], message: value.message });
    if (!maxDiscount.ok) context.addIssue({ code: "custom", path: ["maxDiscount"], message: maxDiscount.message });
    if (!value.ok || !maxDiscount.ok) return z.NEVER;
    return { type: discount.type, value: value.value, maxDiscount: maxDiscount.value };
  });

const windowSchema = z
  .object({ startsOn: textField(readDay), endsOn: textField(readDay) })
  .refine((window) => window.startsOn === null || window.endsOn === null || window.endsOn >= window.startsOn, {
    path: ["endsOn"],
    message: "End on or after the start date",
  });

const limitsSchema = z
  .object({
    usageLimit: textField((raw) => readCount(raw, USAGE_LIMIT_MAX)),
    perCustomerLimit: textField((raw) => readCount(raw, PER_CUSTOMER_LIMIT_MAX)),
  })
  .refine(
    (limits) => limits.usageLimit === null || limits.perCustomerLimit === null || limits.perCustomerLimit <= limits.usageLimit,
    { path: ["perCustomerLimit"], message: "Keep it at or under the total uses" },
  );

export const couponFormSchema = z.object({
  code: codeSchema,
  description: z
    .string()
    .trim()
    .max(COUPON_DESCRIPTION_MAX_LENGTH, `Keep it under ${COUPON_DESCRIPTION_MAX_LENGTH} characters`)
    .transform((value) => value || null),
  discount: discountSchema,
  minSubtotal: textField((raw) => readOptionalAmount(raw, MIN_SUBTOTAL_RANGE)).transform((value) => value ?? 0),
  window: windowSchema,
  limits: limitsSchema,
  isActive: z.boolean(),
});
export type CouponFormInput = z.input<typeof couponFormSchema>;
/** A checked coupon: code uppercased, amounts in cents, days as "YYYY-MM-DD" (UTC), empty limits null. */
export type CouponInput = z.output<typeof couponFormSchema>;

const TEXT_FIELDS = Object.values(COUPON_FIELDS).filter((name) => name !== COUPON_FIELDS.isActive);

/** The posted form: the schema's input, and every field as typed, to echo back after a refusal. */
export function readCouponForm(formData: FormData): { input: CouponFormInput; values: CouponFormValues } {
  const read = (name: CouponFieldName) => readFormText(formData, name);
  const isActive = isFormChecked(formData, COUPON_FIELDS.isActive);
  const values = Object.fromEntries(TEXT_FIELDS.map((name) => [name, read(name)])) as CouponFormValues;
  values[COUPON_FIELDS.isActive] = isActive ? "on" : "";
  return {
    input: {
      code: read(COUPON_FIELDS.code),
      description: read(COUPON_FIELDS.description),
      discount: {
        type: read(COUPON_FIELDS.type),
        value: read(COUPON_FIELDS.value),
        maxDiscount: read(COUPON_FIELDS.maxDiscount),
      },
      minSubtotal: read(COUPON_FIELDS.minSubtotal),
      window: { startsOn: read(COUPON_FIELDS.startsOn), endsOn: read(COUPON_FIELDS.endsOn) },
      limits: { usageLimit: read(COUPON_FIELDS.usageLimit), perCustomerLimit: read(COUPON_FIELDS.perCustomerLimit) },
      isActive,
    },
    values,
  };
}

/** Cents as a person types them: "25" for whole amounts, "24.50" otherwise. */
export function toMoneyInputValue(cents: Money): string {
  return cents % CENTS_PER_UNIT === 0 ? String(cents / CENTS_PER_UNIT) : centsToDecimalString(cents);
}

/** The fields of a stored coupon, as `couponFormValues` reads them. Dates as ISO-8601. */
export interface CouponFormSource {
  code: string;
  description: string | null;
  type: DiscountType;
  value: number;
  maxDiscount: Money | null;
  minSubtotal: Money;
  startsAt: string | null;
  expiresAt: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  isActive: boolean;
}

/** An empty form for a new code: a percentage, switched on, no conditions. */
export const NEW_COUPON_VALUES: CouponFormValues = {
  code: "",
  description: "",
  "discount.type": DiscountType.PERCENTAGE,
  "discount.value": "",
  "discount.maxDiscount": "",
  minSubtotal: "",
  "window.startsOn": "",
  "window.endsOn": "",
  "limits.usageLimit": "",
  "limits.perCustomerLimit": "",
  isActive: "on",
};

function discountValueText(coupon: CouponFormSource): string {
  if (coupon.type === DiscountType.PERCENTAGE) return String(coupon.value);
  return coupon.type === DiscountType.FIXED_AMOUNT ? toMoneyInputValue(coupon.value) : "";
}

/** A stored coupon as the form's defaults: amounts in the store currency, the last valid day as the end. */
export function couponFormValues(coupon: CouponFormSource): CouponFormValues {
  return {
    code: coupon.code,
    description: coupon.description ?? "",
    "discount.type": coupon.type,
    "discount.value": discountValueText(coupon),
    "discount.maxDiscount": coupon.maxDiscount === null ? "" : toMoneyInputValue(coupon.maxDiscount),
    minSubtotal: coupon.minSubtotal > 0 ? toMoneyInputValue(coupon.minSubtotal) : "",
    "window.startsOn": coupon.startsAt ? toDateInputValue(new Date(coupon.startsAt)) : "",
    "window.endsOn": coupon.expiresAt ? toDateInputValue(lastValidDay(new Date(coupon.expiresAt))) : "",
    "limits.usageLimit": coupon.usageLimit === null ? "" : String(coupon.usageLimit),
    "limits.perCustomerLimit": coupon.perCustomerLimit === null ? "" : String(coupon.perCustomerLimit),
    isActive: coupon.isActive ? "on" : "",
  };
}
