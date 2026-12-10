import type { Metadata } from "next";
import { Suspense } from "react";

import { AddressBook } from "@/components/account/dashboard/address-book";
import { AddressBookSkeleton } from "@/components/account/dashboard/address-book-skeleton";
import { PageTransition } from "@/components/motion/page-transition";
import { routes } from "@/config/routes";
import { requireUser } from "@/lib/auth";
import { ADDRESS_LABEL_MAX_LENGTH } from "@/lib/validation/account";
import { getAddressBook, MAX_SAVED_ADDRESSES } from "@/server/account";

export const metadata: Metadata = {
  title: "Addresses",
  robots: { index: false, follow: true },
};

/**
 * Reads the address book and the customer's name (request data) under the page's Suspense. A new
 * address starts with the customer's name and the country of their default address.
 */
async function AddressesContent() {
  const [addresses, user] = await Promise.all([getAddressBook(), requireUser(routes.accountAddresses())]);
  return (
    <AddressBook
      addresses={addresses}
      maxAddresses={MAX_SAVED_ADDRESSES}
      labelMaxLength={ADDRESS_LABEL_MAX_LENGTH}
      newAddressDefaults={{ firstName: user.firstName, lastName: user.lastName, country: addresses[0]?.country }}
    />
  );
}

/** The addresses checkout offers: add, change, make default and remove them. */
export default function AccountAddressesPage() {
  return (
    <PageTransition>
      <Suspense fallback={<AddressBookSkeleton />}>
        <AddressesContent />
      </Suspense>
    </PageTransition>
  );
}
