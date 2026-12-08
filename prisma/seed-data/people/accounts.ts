/**
 * The two accounts people sign in with: the store admin and the demo customer. Their email addresses
 * and passwords come from the SEED_* environment variables (see .env.example); everything else about
 * them is fixed here so the demo always shows the same people.
 */
import type { AddressSnapshot } from "@/types/order";

export type SeedAccountAddress = AddressSnapshot & {
  label: string;
  isDefaultShipping: boolean;
  isDefaultBilling: boolean;
};

export type SeedAccountProfile = {
  firstName: string;
  lastName: string;
  phone: string | null;
  createdDaysAgo: number;
  /** Minutes before the moment of seeding that the account last signed in. */
  lastLoginMinutesAgo: number;
  marketingOptIn: boolean;
  addresses: readonly SeedAccountAddress[];
};

export const ADMIN_PROFILE: SeedAccountProfile = {
  firstName: "Freja",
  lastName: "Holm",
  phone: null,
  createdDaysAgo: 560,
  lastLoginMinutesAgo: 95,
  marketingOptIn: false,
  addresses: [],
};

/** "US 555-01xx" numbers are reserved for fiction, so the demo customer's phone can never ring anyone. */
export const DEMO_CUSTOMER_PROFILE: SeedAccountProfile = {
  firstName: "Mira",
  lastName: "Kjeldsen",
  phone: "+1 718 555 0142",
  createdDaysAgo: 212,
  lastLoginMinutesAgo: 1_340,
  marketingOptIn: true,
  addresses: [
    {
      label: "Home",
      firstName: "Mira",
      lastName: "Kjeldsen",
      company: null,
      line1: "48 Linden Street",
      line2: "Apartment 3B",
      city: "Brooklyn",
      region: "NY",
      postalCode: "11221",
      country: "US",
      phone: "+1 718 555 0142",
      isDefaultShipping: true,
      isDefaultBilling: true,
    },
    {
      label: "Studio",
      firstName: "Mira",
      lastName: "Kjeldsen",
      company: "Kjeldsen Sound Design",
      line1: "210 Water Street",
      line2: "Floor 4",
      city: "New York",
      region: "NY",
      postalCode: "10038",
      country: "US",
      phone: "+1 212 555 0187",
      isDefaultShipping: false,
      isDefaultBilling: false,
    },
  ],
};
