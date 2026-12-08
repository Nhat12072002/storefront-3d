import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { AddressDTO } from "@/types/account";
import type { CheckoutCustomerDTO } from "@/types/order";

/**
 * What checkout knows about a signed-in customer: contact details and saved addresses, to prefill the
 * form. Interim reads: the account service (src/server/account) is the intended owner of addresses.
 */
const addressSelect = {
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

/** Saved addresses, the default shipping address first, then the most recently changed. */
export function listCustomerAddresses(userId: string): Promise<AddressDTO[]> {
  return db.address.findMany({
    where: { userId },
    orderBy: [{ isDefaultShipping: "desc" }, { updatedAt: "desc" }, { id: "desc" }],
    select: addressSelect,
  });
}

export function findCheckoutCustomer(userId: string): Promise<CheckoutCustomerDTO | null> {
  return db.user.findUnique({
    where: { id: userId },
    select: { email: true, firstName: true, lastName: true, phone: true },
  });
}
