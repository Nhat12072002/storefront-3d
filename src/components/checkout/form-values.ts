import { SHIPPING_COUNTRIES } from "@/config/store";
import type { ADDRESS_FIELDS, AddressFormValues } from "@/lib/validation/checkout";
import type { AddressDTO } from "@/types/account";

/** Field errors as the checkout action returns them, keyed by the form field name. */
export type FieldErrors = Record<string, string[]> | undefined;

export type AddressField = (typeof ADDRESS_FIELDS)[number];

/** Starting values of one address group; missing fields start empty. */
export type AddressDefaults = Partial<AddressFormValues>;

/** The two address groups of the checkout form (`shippingAddress.city`, `billingAddress.city`). */
export type AddressGroup = "shippingAddress" | "billingAddress";

/** Country preselected for a shopper the store knows nothing about: the first one it ships to. */
export const DEFAULT_COUNTRY_CODE: string = SHIPPING_COUNTRIES[0].code;

/** First message for a field, or null. */
export function fieldError(errors: FieldErrors, name: string): string | null {
  return errors?.[name]?.[0] ?? null;
}

/** Form defaults from a saved address of the signed-in customer. */
export function addressDefaultsFrom(address: AddressDTO): AddressDefaults {
  return {
    firstName: address.firstName,
    lastName: address.lastName,
    company: address.company ?? "",
    line1: address.line1,
    line2: address.line2 ?? "",
    city: address.city,
    region: address.region ?? "",
    postalCode: address.postalCode,
    country: address.country,
  };
}

/**
 * The address group out of the values a failed submission echoed back ("shippingAddress.city" →
 * city), or null when the form has not been submitted yet.
 */
export function addressDefaultsFromValues(
  values: Record<string, string> | undefined,
  group: AddressGroup,
): AddressDefaults | null {
  if (!values) return null;
  const prefix = `${group}.`;
  const entries = Object.entries(values).filter(([name]) => name.startsWith(prefix));
  if (entries.length === 0) return null;
  return Object.fromEntries(entries.map(([name, value]) => [name.slice(prefix.length), value]));
}

/** Display name of a country code the store ships to. */
export function countryName(code: string): string {
  return SHIPPING_COUNTRIES.find((country) => country.code === code)?.name ?? code;
}

/** One line for a saved address: "Istedgade 12, 1650 Copenhagen, Denmark". */
export function formatAddressLine(address: Pick<AddressDTO, "line1" | "postalCode" | "city" | "country">): string {
  return `${address.line1}, ${address.postalCode} ${address.city}, ${countryName(address.country)}`;
}
