import type { Metadata } from "next";
import { Suspense } from "react";

import { CustomerList, CustomerListSkeleton } from "@/components/admin/customers/customer-list";
import { AdminPageHeader } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Customers",
};

/** Everyone with an account. The header is static; the list reads the session and the accounts, so it streams in. */
export default function AdminCustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  return (
    <>
      <AdminPageHeader
        section="customers"
        title="Customers"
        lead="Everyone with an account, with what they have ordered. Spend counts paid orders; unpaid, cancelled and refunded ones add nothing."
      />
      <Suspense fallback={<CustomerListSkeleton />}>
        <CustomerList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
