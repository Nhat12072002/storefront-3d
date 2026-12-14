/**
 * The accounts people sign in with: the store admin, the demo customer and the staff test accounts, one
 * per preset role below Owner. Their email addresses and passwords come from the SEED_* environment
 * variables (see .env.example); everything else about them is fixed here so the demo always shows the
 * same people.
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

/** A staff member who works in the admin and never shops: no phone, no addresses, no newsletter. */
function staffProfile(firstName: string, lastName: string, createdDaysAgo: number, lastLoginMinutesAgo: number): SeedAccountProfile {
  return { firstName, lastName, phone: null, createdDaysAgo, lastLoginMinutesAgo, marketingOptIn: false, addresses: [] };
}

/**
 * The people behind the staff test accounts, by preset role id (prisma/seed-data/support/logins.ts
 * lists the presets that get one). `npm run db:seed:staff` gives its accounts the same names.
 */
export const STAFF_TEST_PROFILES: Readonly<Record<string, SeedAccountProfile>> = {
  "role-admin": staffProfile("Astrid", "Lund", 480, 240),
  "role-manager": staffProfile("Jonas", "Berg", 365, 50),
  "role-catalog": staffProfile("Ida", "Moreau", 210, 1_500),
  "role-warehouse": staffProfile("Tomas", "Novak", 160, 30),
  "role-support": staffProfile("Lan", "Tran", 120, 75),
  "role-viewer": staffProfile("Noor", "Haddad", 40, 4_300),
};

/** The profile of a preset's test account. Throws for a role that has none. */
export function staffTestProfile(roleId: string): SeedAccountProfile {
  const profile = STAFF_TEST_PROFILES[roleId];
  if (!profile) throw new Error(`No staff test profile for the role ${roleId}.`);
  return profile;
}
