import type { Metadata } from "next";
import { Suspense } from "react";

import { UserSheet, UserSheetSkeleton } from "@/components/admin/users/user-sheet";

export const metadata: Metadata = {
  title: "Account",
};

/**
 * One account's sheet. The id is a runtime param (accounts are private, none is listed ahead of
 * time) and the account is request data, so both are read under the page's <Suspense>.
 */
export default function AdminUserPage({ params, searchParams }: PageProps<"/admin/users/[userId]">) {
  return (
    <Suspense fallback={<UserSheetSkeleton />}>
      <UserSheet params={params} searchParams={searchParams} />
    </Suspense>
  );
}
