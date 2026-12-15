import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/kit";
import { NewRoleForm, RoleFormSkeleton } from "@/components/admin/roles/role-sheet";

export const metadata: Metadata = {
  title: "New role",
};

/**
 * A new role (`roles.manage`), blank or a copy of `?from=<id>`. The header is static; the form reads
 * the session and the role it copies, so it streams in.
 */
export default function AdminNewRolePage({ searchParams }: PageProps<"/admin/roles/new">) {
  return (
    <>
      <AdminPageHeader
        section="roles"
        crumbs={[{ label: "New role" }]}
        title="New role"
        lead="A named set of permissions. It grants nothing until someone is given it."
      />
      <Suspense fallback={<RoleFormSkeleton />}>
        <NewRoleForm searchParams={searchParams} />
      </Suspense>
    </>
  );
}
