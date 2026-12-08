/**
 * Generated postal addresses and phone numbers. Every address is checked against the checkout's own
 * address schema, so a seeded order can be re-shipped or edited through the real forms.
 */
import { addressSchema } from "@/lib/validation/address";
import type { ShippingCountryCode } from "@/config/store";
import type { AddressSnapshot } from "@/types/order";

import { ADDRESSING_BY_COUNTRY, type StreetNumberStyle } from "../people/places";
import type { Rng } from "../support/random";

const HOUSE_NUMBER = { min: 1, max: 240 } as const;
const BLOCK_NUMBER = { min: 1, max: 6 } as const;
const BUILDING_NUMBER = { min: 1, max: 24 } as const;
const UNIT_NUMBER = { min: 1, max: 15 } as const;
const SECOND_LINE_CHANCE = 0.3;

/**
 * Phone numbers only where a range is reserved for fiction, so no seeded number can ring a real
 * person: US 555-0100 to 555-0199, UK 07700 900000 to 900999 and Australia 0491 570 000 to 570 999.
 */
const FICTIONAL_PHONES: Partial<Record<ShippingCountryCode, (rng: Rng) => string>> = {
  US: (rng) => `+1 ${rng.pick(["212", "312", "415", "503", "512", "617", "718", "720", "206"])} 555 01${pad(rng.int(0, 99), 2)}`,
  GB: (rng) => `+44 7700 900${pad(rng.int(0, 999), 3)}`,
  AU: (rng) => `+61 491 570 ${pad(rng.int(0, 999), 3)}`,
};

/** How a flat or floor is written on the second line, for the countries where people usually write one. */
const SECOND_LINES: Partial<Record<ShippingCountryCode, (rng: Rng) => string>> = {
  US: (rng) => `Apartment ${rng.int(1, 9)}${rng.pick(["A", "B", "C", "D"])}`,
  CA: (rng) => `Unit ${rng.int(101, 1204)}`,
  GB: (rng) => `Flat ${rng.int(1, 12)}`,
  AU: (rng) => `Unit ${rng.int(1, 30)}`,
  DK: (rng) => `${rng.int(1, 5)}. ${rng.pick(["th.", "tv.", "mf."])}`,
  SE: (rng) => `Lgh ${rng.int(1001, 1503)}`,
  FR: (rng) => `Bâtiment ${rng.pick(["A", "B", "C"])}`,
  SG: (rng) => `#${pad(rng.int(2, 24), 2)}-${pad(rng.int(1, 40), 2)}`,
  JP: (rng) => `Room ${rng.int(1, 9)}0${rng.int(1, 9)}`,
};

function pad(value: number, length: number): string {
  return String(value).padStart(length, "0");
}

function streetLine(style: StreetNumberStyle, street: string, rng: Rng): string {
  if (style === "block") {
    const block = rng.int(BLOCK_NUMBER.min, BLOCK_NUMBER.max);
    return `${block}-${rng.int(BUILDING_NUMBER.min, BUILDING_NUMBER.max)}-${rng.int(UNIT_NUMBER.min, UNIT_NUMBER.max)} ${street}`;
  }
  const number = rng.int(HOUSE_NUMBER.min, HOUSE_NUMBER.max);
  return style === "number-first" ? `${number} ${street}` : `${street} ${number}`;
}

export function fictionalPhone(country: ShippingCountryCode, rng: Rng): string | null {
  return FICTIONAL_PHONES[country]?.(rng) ?? null;
}

export interface AddressOwner {
  firstName: string;
  lastName: string;
  phone: string | null;
}

/** A plausible address in `country`. Throws if it would not pass the checkout's address validation. */
export function generateAddress(country: ShippingCountryCode, owner: AddressOwner, rng: Rng): AddressSnapshot {
  const addressing = ADDRESSING_BY_COUNTRY[country];
  const place = rng.pick(addressing.places);
  const secondLine = SECOND_LINES[country];
  const address: AddressSnapshot = {
    firstName: owner.firstName,
    lastName: owner.lastName,
    company: null,
    line1: streetLine(addressing.numberStyle, rng.pick(place.streets), rng),
    line2: secondLine && rng.chance(SECOND_LINE_CHANCE) ? secondLine(rng) : null,
    city: place.city,
    region: place.region,
    postalCode: rng.pick(place.postalCodes),
    country,
    phone: owner.phone,
  };
  assertValidAddress(address);
  return address;
}

export function assertValidAddress(address: AddressSnapshot): void {
  const result = addressSchema.safeParse({
    ...address,
    company: address.company ?? undefined,
    line2: address.line2 ?? undefined,
    region: address.region ?? undefined,
    phone: address.phone ?? undefined,
  });
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Generated address in ${address.city}, ${address.country} is invalid: ${problems}`);
  }
}
