import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/kit";
import {
  NewAccountLink,
  UserFigures,
  UserFiguresSkeleton,
  UserList,
  UserListSkeleton,
} from "@/components/admin/users/user-list";

export const metadata: Metadata = {
  title: "Users",
};

/**
 * Every account, customers and staff. The header is static; "New account" shows only to a role that
 * may create one, and the figures and the list read the session and the accounts, so they stream in.
 */
export default function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <>
      <AdminPageHeader
        section="users"
        title="Users"
        lead="Every account, customers and staff."
        actions={
          <Suspense fallback={null}>
            <NewAccountLink />
          </Suspense>
        }
      />
      <Suspense fallback={<UserFiguresSkeleton />}>
        <UserFigures />
      </Suspense>
      <Suspense fallback={<UserListSkeleton />}>
        <UserList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
