import type { Metadata } from "next";
import { Suspense } from "react";

import { RoleSheet, RoleSheetSkeleton } from "@/components/admin/roles/role-sheet";

export const metadata: Metadata = {
  title: "Role",
};

/**
 * One role. The id is a runtime param (none is listed ahead of time) and what the sheet lets the
 * viewer change depends on who asks, so both are read under the page's <Suspense>.
 */
export default function AdminRolePage({ params }: PageProps<"/admin/roles/[roleId]">) {
  return (
    <Suspense fallback={<RoleSheetSkeleton />}>
      <RoleSheet params={params} />
    </Suspense>
  );
}
