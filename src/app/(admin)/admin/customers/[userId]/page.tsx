import type { Metadata } from "next";
import { Suspense } from "react";

import { CustomerSheet, CustomerSheetSkeleton } from "@/components/admin/customers/customer-sheet";

export const metadata: Metadata = {
  title: "Customer",
};

/**
 * One customer's sheet. The id is a runtime param (accounts are private, none is listed ahead of
 * time) and the account is request data, so both are read under the page's <Suspense>.
 */
export default function AdminCustomerPage({ params }: PageProps<"/admin/customers/[userId]">) {
  return (
    <Suspense fallback={<CustomerSheetSkeleton />}>
      <CustomerSheet params={params} />
    </Suspense>
  );
}
