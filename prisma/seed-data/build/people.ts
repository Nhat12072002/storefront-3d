/**
 * The people of the demo: the admin, the demo customer, the staff test accounts, generated customers
 * with accounts, and guests who check out without one. Users and their saved addresses become rows;
 * guests only appear on orders.
 */
import { SHIPPING_COUNTRIES, type ShippingCountryCode } from "@/config/store";
import { slugify } from "@/lib/utils";
import type { AddressSnapshot } from "@/types/order";

import { ADMIN_PROFILE, DEMO_CUSTOMER_PROFILE, type SeedAccountProfile } from "../people/accounts";
import { CUSTOMER_COUNTRY_WEIGHTS, EMAIL_DOMAINS, NAMES_BY_COUNTRY } from "../people/names";
import { daysBefore } from "../support/clock";
import { seedId } from "../support/ids";
import type { Rng } from "../support/random";

import { assertValidAddress, fictionalPhone, generateAddress } from "./addresses";

export const GENERATED_CUSTOMER_COUNT = 60;

/** Account ages of generated customers: some signed up before the order history begins. */
const ACCOUNT_AGE_DAYS = { min: 3, max: 700 } as const;
/** Skews account ages toward recent sign-ups, as a growing shop would see. */
const ACCOUNT_AGE_SKEW = 1.4;
const MARKETING_OPT_IN_CHANCE = 0.4;
const SECOND_ADDRESS_CHANCE = 0.2;
const SECOND_ADDRESS_LABELS = ["Work", "Studio", "Parents"] as const;
/** How often a customer orders, relative to others: a few regulars, many occasional buyers. */
const ORDER_FREQUENCY = [
  { weight: 1.6, share: 0.15 },
  { weight: 1, share: 0.5 },
  { weight: 0.5, share: 0.35 },
] as const;

/** Letters that Unicode normalisation cannot reduce to ASCII, written the way their owners type them. */
const EMAIL_TRANSLITERATIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/æ/g, "ae"],
  [/ø/g, "oe"],
  [/å/g, "aa"],
  [/ß/g, "ss"],
];

export interface SeedAccountCredentials {
  email: string;
  passwordHash: string;
}

/** A staff test account: the preset role it holds (an id from STAFF_TEST_PROFILES) and its sign-in. */
export interface SeedStaffCredentials extends SeedAccountCredentials {
  roleId: string;
}

export interface SeedAccounts {
  admin: SeedAccountCredentials;
  customer: SeedAccountCredentials;
  /** The configured staff test accounts; empty when no SEED_STAFF_* password is set. */
  staff: readonly SeedStaffCredentials[];
}

export interface Person {
  /** null for a guest who checked out without an account. */
  userId: string | null;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  /** When the account was created; null for guests. */
  createdAt: Date | null;
  marketingOptIn: boolean;
  /** Relative chance of being the customer of a generated order. */
  orderWeight: number;
  /** Saved addresses, default first. Guests have exactly one: the address they typed at checkout. */
  addresses: ReadonlyArray<AddressSnapshot & { label: string | null }>;
}

/** What the factory makes before the person gets an account (or stays a guest). */
type GeneratedPerson = Omit<Person, "userId" | "createdAt" | "marketingOptIn" | "orderWeight"> & {
  country: ShippingCountryCode;
};

const COUNTRY_CODES: readonly ShippingCountryCode[] = SHIPPING_COUNTRIES.map((country) => country.code);

/** "Wei Ling" + "Sørensen" -> "weiling.soerensen": ASCII only, no separators inside a name. */
function emailLocalPart(firstName: string, lastName: string): string {
  const compact = (name: string) => {
    const ascii = EMAIL_TRANSLITERATIONS.reduce((text, [letter, spelling]) => text.replace(letter, spelling), name.toLowerCase());
    return slugify(ascii).replace(/-/g, "");
  };
  return `${compact(firstName)}.${compact(lastName)}`;
}

/** Makes people with unique email addresses. Also used for guests and newsletter-only subscribers. */
export class PersonFactory {
  private readonly usedEmails = new Set<string>();

  constructor(reservedEmails: readonly string[]) {
    for (const email of reservedEmails) this.usedEmails.add(email);
  }

  /** Claim an address that some other part of the seed already decided on. */
  reserve(email: string): void {
    this.usedEmails.add(email);
  }

  private uniqueEmail(firstName: string, lastName: string, rng: Rng): string {
    const localPart = emailLocalPart(firstName, lastName);
    const domain = rng.pick(EMAIL_DOMAINS);
    let email = `${localPart}@${domain}`;
    for (let suffix = 2; this.usedEmails.has(email); suffix += 1) email = `${localPart}${suffix}@${domain}`;
    this.usedEmails.add(email);
    return email;
  }

  /** A new person in a country picked by CUSTOMER_COUNTRY_WEIGHTS, with one generated address. */
  create(rng: Rng): GeneratedPerson {
    const country = rng.weighted(COUNTRY_CODES, (code) => CUSTOMER_COUNTRY_WEIGHTS[code]);
    const names = NAMES_BY_COUNTRY[country];
    const firstName = rng.pick(names.firstNames);
    const lastName = rng.pick(names.lastNames);
    const phone = fictionalPhone(country, rng);
    const address = generateAddress(country, { firstName, lastName, phone }, rng);
    return {
      country,
      email: this.uniqueEmail(firstName, lastName, rng),
      firstName,
      lastName,
      phone,
      addresses: [{ ...address, label: null }],
    };
  }

  createGuest(rng: Rng): Person {
    const { email, firstName, lastName, phone, addresses } = this.create(rng);
    return { userId: null, email, firstName, lastName, phone, addresses, createdAt: null, marketingOptIn: false, orderWeight: 0 };
  }
}

function pickOrderWeight(rng: Rng): number {
  return rng.weighted(ORDER_FREQUENCY, (entry) => entry.share).weight;
}

function createCustomer(factory: PersonFactory, rng: Rng, now: Date): Person {
  const { country, ...base } = factory.create(rng);
  const span = ACCOUNT_AGE_DAYS.max - ACCOUNT_AGE_DAYS.min;
  const ageDays = ACCOUNT_AGE_DAYS.min + span * rng.next() ** ACCOUNT_AGE_SKEW;
  const addresses = base.addresses.map((address) => ({ ...address, label: "Home" }));
  if (rng.chance(SECOND_ADDRESS_CHANCE)) {
    const second = generateAddress(country, { firstName: base.firstName, lastName: base.lastName, phone: base.phone }, rng);
    addresses.push({ ...second, label: rng.pick(SECOND_ADDRESS_LABELS) });
  }
  return {
    ...base,
    userId: seedId("user", base.email),
    createdAt: daysBefore(now, ageDays),
    marketingOptIn: rng.chance(MARKETING_OPT_IN_CHANCE),
    orderWeight: pickOrderWeight(rng),
    addresses,
  };
}

export function createGeneratedCustomers(factory: PersonFactory, rng: Rng, now: Date): Person[] {
  return Array.from({ length: GENERATED_CUSTOMER_COUNT }, (_, index) =>
    createCustomer(factory, rng.fork(`customer-${index}`), now),
  );
}

/** The admin, the demo customer or a staff test account: fixed profile, email from the environment. */
export function createAccountPerson(profile: SeedAccountProfile, email: string, now: Date): Person {
  for (const address of profile.addresses) assertValidAddress(address);
  return {
    userId: seedId("user", email),
    email,
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone,
    createdAt: daysBefore(now, profile.createdDaysAgo),
    marketingOptIn: profile.marketingOptIn,
    orderWeight: 0,
    addresses: profile.addresses,
  };
}

export const ACCOUNT_PROFILES = { admin: ADMIN_PROFILE, customer: DEMO_CUSTOMER_PROFILE } as const;
