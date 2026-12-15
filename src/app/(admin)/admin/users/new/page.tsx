import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPageHeader } from "@/components/admin/kit";
import { NewAccount, NewAccountSkeleton } from "@/components/admin/users/new-account";

export const metadata: Metadata = {
  title: "New account",
};

/** A new account (`users.create`). The header is static; the form checks the session and reads the roles, so it streams in. */
export default function AdminNewUserPage({ searchParams }: PageProps<"/admin/users/new">) {
  return (
    <>
      <AdminPageHeader
        section="users"
        crumbs={[{ label: "New account" }]}
        title="New account"
        lead="A customer account, or a staff account with a role. No email is sent: you hand the password over."
      />
      <Suspense fallback={<NewAccountSkeleton />}>
        <NewAccount searchParams={searchParams} />
      </Suspense>
    </>
  );
}
