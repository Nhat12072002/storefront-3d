import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { SESSION_USER_SELECT } from "@/lib/auth/session-user";
import type { AccountProfileDTO, AddressDTO } from "@/types/account";

/** Columns of an address book entry; the payload is exactly `AddressDTO`. */
export const addressSelect = {
  id: true,
  label: true,
  firstName: true,
  lastName: true,
  company: true,
  line1: true,
  line2: true,
  city: true,
  region: true,
  postalCode: true,
  country: true,
  phone: true,
  isDefaultShipping: true,
  isDefaultBilling: true,
} satisfies Prisma.AddressSelect;

/** Default shipping first, then default billing, then the most recently changed. */
export const addressOrderBy = [
  { isDefaultShipping: "desc" },
  { isDefaultBilling: "desc" },
  { updatedAt: "desc" },
  { id: "desc" },
] satisfies Prisma.AddressOrderByWithRelationInput[];

/**
 * The profile goes to the browser whole (`AccountProfileDTO`), so it builds on the session's own columns
 * only: never an access field, a status or the password flag.
 */
export const profileSelect = {
  ...SESSION_USER_SELECT,
  phone: true,
  marketingOptIn: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type ProfileRow = Prisma.UserGetPayload<{ select: typeof profileSelect }>;
type AddressRow = Prisma.AddressGetPayload<{ select: typeof addressSelect }>;

export function toProfileDTO(row: ProfileRow): AccountProfileDTO {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

export function toAddressDTO(row: AddressRow): AddressDTO {
  return { ...row };
}
