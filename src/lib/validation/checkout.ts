/**
 * Validation for placing an order. The checkout form posts flat field names (listed below) that
 * `readPlaceOrderForm` turns into the object `placeOrderSchema` validates; field errors come back
 * under the same dotted names, so each one can be shown under its input.
 *
 * Form fields:
 *   email, phone (optional)
 *   shippingAddress.<field> for every field in ADDRESS_FIELDS
 *   billingSameAsShipping ("on" when the billing address is the shipping address)
 *   billingAddress.<field> (only read when billingSameAsShipping is not checked)
 *   shippingMethodCode, customerNote (optional), acceptsTerms ("on")
 *   expectedTotal (optional, hidden): the grand total in cents the visitor was shown. When present and
 *   different from the total computed at submission, the order is refused with CONFLICT instead of
 *   charging an amount the visitor never saw.
 */
import { z } from "zod";

import { addressSchema, phoneSchema, type AddressInput } from "@/lib/validation/address";

import { shippingMethodCodeSchema } from "./cart";

export const ADDRESS_FIELDS = [
  "firstName",
  "lastName",
  "company",
  "line1",
  "line2",
  "city",
  "region",
  "postalCode",
  "country",
  "phone",
] as const;

export const SAME_BILLING_ADDRESS = "same";
export const CUSTOMER_NOTE_MAX_LENGTH = 500;
const EMAIL_MAX_LENGTH = 254;
const CHECKED_VALUES: ReadonlySet<string> = new Set(["on", "true", "1"]);

/** Addresses are stored lowercase (see prisma/schema.prisma). */
export const checkoutEmailSchema = z
  .string({ error: "Enter your email address" })
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address").max(EMAIL_MAX_LENGTH, "Enter a valid email address"));

/**
 * "same", or a full address. Validated field by field so every billing error is reported under
 * `billingAddress.<field>`, even while other parts of the form are still invalid.
 */
const billingAddressSchema = z.unknown().transform((value, context): AddressInput | typeof SAME_BILLING_ADDRESS => {
  if (value === SAME_BILLING_ADDRESS) return SAME_BILLING_ADDRESS;
  const parsed = addressSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  for (const issue of parsed.error.issues) {
    context.addIssue({ code: "custom", message: issue.message, path: issue.path });
  }
  return z.NEVER;
});

export const placeOrderSchema = z.object({
  email: checkoutEmailSchema,
  phone: z
    .union([phoneSchema, z.literal("")])
    .nullish()
    .transform((value) => (value ? value : null)),
  shippingAddress: addressSchema,
  billingAddress: billingAddressSchema,
  shippingMethodCode: shippingMethodCodeSchema,
  customerNote: z
    .string()
    .trim()
    .max(CUSTOMER_NOTE_MAX_LENGTH, `Keep the note under ${CUSTOMER_NOTE_MAX_LENGTH} characters`)
    .nullish()
    .transform((value) => (value ? value : null)),
  acceptsTerms: z.boolean().refine((value) => value, "Accept the terms to place your order"),
  expectedTotal: z.number().int().nonnegative().nullish().transform((value) => value ?? null),
});

export type PlaceOrderInput = z.input<typeof placeOrderSchema>;
export type PlaceOrderData = z.infer<typeof placeOrderSchema>;

function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** One text value per address field, exactly as the visitor typed it. */
export type AddressFormValues = Record<(typeof ADDRESS_FIELDS)[number], string>;

/**
 * Written out field by field (not built with Object.fromEntries) so the result is typed as an address
 * and can go straight into `placeOrderSchema`.
 */
function readAddress(formData: FormData, prefix: string): AddressFormValues {
  const read = (field: (typeof ADDRESS_FIELDS)[number]): string => readText(formData, `${prefix}.${field}`);
  return {
    firstName: read("firstName"),
    lastName: read("lastName"),
    company: read("company"),
    line1: read("line1"),
    line2: read("line2"),
    city: read("city"),
    region: read("region"),
    postalCode: read("postalCode"),
    country: read("country"),
    phone: read("phone"),
  };
}

function readCents(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  return Number(raw.trim());
}

export interface PlaceOrderForm {
  /** What the visitor typed, keyed by field name, to echo back after a failed submit. */
  values: Record<string, string>;
  /** Input for `placeOrderSchema`. */
  input: PlaceOrderInput;
}

/** Turn the checkout form's FormData into schema input plus the values to echo back. */
export function readPlaceOrderForm(formData: FormData): PlaceOrderForm {
  const shippingAddress = readAddress(formData, "shippingAddress");
  const isBillingSame = CHECKED_VALUES.has(readText(formData, "billingSameAsShipping"));
  const billingAddress = isBillingSame ? null : readAddress(formData, "billingAddress");
  const values: Record<string, string> = {
    email: readText(formData, "email"),
    phone: readText(formData, "phone"),
    shippingMethodCode: readText(formData, "shippingMethodCode"),
    customerNote: readText(formData, "customerNote"),
    billingSameAsShipping: isBillingSame ? "on" : "",
    acceptsTerms: CHECKED_VALUES.has(readText(formData, "acceptsTerms")) ? "on" : "",
  };
  for (const [field, value] of Object.entries(shippingAddress)) values[`shippingAddress.${field}`] = value;
  for (const [field, value] of Object.entries(billingAddress ?? {})) values[`billingAddress.${field}`] = value;

  return {
    values,
    input: {
      email: values.email,
      phone: values.phone,
      shippingAddress,
      billingAddress: billingAddress ?? SAME_BILLING_ADDRESS,
      shippingMethodCode: values.shippingMethodCode,
      customerNote: values.customerNote,
      acceptsTerms: values.acceptsTerms === "on",
      expectedTotal: readCents(readText(formData, "expectedTotal")),
    },
  };
}
