import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/kit";
import { RoleComparisonGrid, RoleComparisonSkeleton } from "@/components/admin/roles/role-compare";
import { NewRoleLink, RoleList, RoleListSkeleton } from "@/components/admin/roles/role-list";

export const metadata: Metadata = {
  title: "Roles",
};

/**
 * Every staff role, then every permission compared across them. The header is static; "New role"
 * shows only to a role that may make one, and the list and the grid read the session and the roles,
 * so all three stream in.
 */
export default function AdminRolesPage() {
  return (
    <>
      <AdminPageHeader
        section="roles"
        title="Roles"
        lead="Named sets of permissions. Staff hold one role each, and see only what it opens."
        actions={
          <Suspense fallback={null}>
            <NewRoleLink />
          </Suspense>
        }
      />
      <Suspense fallback={<RoleListSkeleton />}>
        <RoleList />
      </Suspense>
      <Suspense fallback={<RoleComparisonSkeleton />}>
        <RoleComparisonGrid />
      </Suspense>
    </>
  );
}
