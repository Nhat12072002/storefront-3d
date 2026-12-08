/**
 * Postal address validation shared by checkout and the account address book.
 */
import { z } from "zod";

import { hasRegionList, isValidRegion } from "@/config/regions";
import { SHIPPING_COUNTRIES } from "@/config/store";

const COUNTRY_CODES = SHIPPING_COUNTRIES.map((country) => country.code) as [string, ...string[]];

/** Postal code formats for the countries we ship to. Anything else falls back to a loose check. */
const POSTAL_CODE_PATTERNS: Record<string, RegExp> = {
  US: /^\d{5}(-\d{4})?$/,
  CA: /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/,
  GB: /^[A-Za-z]{1,2}\d[A-Za-z\d]?\s?\d[A-Za-z]{2}$/,
  DE: /^\d{5}$/,
  FR: /^\d{5}$/,
  NL: /^\d{4}\s?[A-Za-z]{2}$/,
  DK: /^\d{4}$/,
  SE: /^\d{3}\s?\d{2}$/,
  AU: /^\d{4}$/,
  JP: /^\d{3}-?\d{4}$/,
  SG: /^\d{6}$/,
  VN: /^\d{5,6}$/,
};
const FALLBACK_POSTAL_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 -]{1,10}$/;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : null));

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number");

export const addressSchema = z
  .object({
    firstName: z.string().trim().min(1, "Enter a first name").max(60),
    lastName: z.string().trim().min(1, "Enter a last name").max(60),
    company: optionalText(80),
    line1: z.string().trim().min(3, "Enter a street address").max(120),
    line2: optionalText(120),
    city: z.string().trim().min(1, "Enter a city").max(80),
    region: optionalText(80),
    postalCode: z.string().trim().min(2, "Enter a postal code").max(12),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .refine((code) => COUNTRY_CODES.includes(code), "We do not ship to this country yet"),
    phone: z
      .union([phoneSchema, z.literal("")])
      .optional()
      .transform((value) => (value ? value : null)),
  })
  .superRefine((address, context) => {
    const pattern = POSTAL_CODE_PATTERNS[address.country] ?? FALLBACK_POSTAL_CODE_PATTERN;
    if (!pattern.test(address.postalCode)) {
      context.addIssue({ code: "custom", path: ["postalCode"], message: "Enter a valid postal code for this country" });
    }
    // Countries with a fixed region list need a valid code: it drives the tax estimate.
    if (hasRegionList(address.country) && !(address.region && isValidRegion(address.country, address.region))) {
      context.addIssue({ code: "custom", path: ["region"], message: "Select a state or province" });
    }
  });

/** Validated address, structurally compatible with AddressSnapshot in src/types/order.ts. */
export type AddressInput = z.infer<typeof addressSchema>;

/** Convert zod issues into the `fieldErrors` shape used by ActionResult / FormState. */
export function toFieldErrors(error: z.ZodError, pathPrefix = ""): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = pathPrefix + issue.path.join(".");
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}
