import type { Metadata } from "next";
import { Suspense } from "react";

import { AuditList, AuditListSkeleton } from "@/components/admin/audit/audit-list";
import { AdminPageHeader, type RawSearchParams } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Audit log",
};

/**
 * Spelled out rather than PageProps<"/admin/audit">, which exists only once Next.js has generated the
 * route types with this page in them.
 */
interface AdminAuditPageProps {
  searchParams: Promise<RawSearchParams>;
}

/**
 * The access audit log: every change to accounts, roles and passwords, every export and every refused
 * access change, newest first. Read only. The header is static and the same for every viewer; the
 * list reads the session, the URL and the events, so it streams in under Suspense.
 */
export default function AdminAuditPage({ searchParams }: AdminAuditPageProps) {
  return (
    <>
      <AdminPageHeader
        section="audit"
        title="Audit log"
        lead="Every change to accounts, roles and passwords, every export, and every refused access change. Nothing here can be edited."
      />
      <Suspense fallback={<AuditListSkeleton />}>
        <AuditList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
