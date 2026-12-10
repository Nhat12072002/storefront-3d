import "server-only";

import type { Prisma } from "@/generated/prisma/client";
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

/** The columns a session exposes (`SessionUser`). Never the password hash. */
export const sessionUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
} satisfies Prisma.UserSelect;

export const profileSelect = {
  ...sessionUserSelect,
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
