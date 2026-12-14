import type { Metadata } from "next";
import { Suspense } from "react";

import {
  NewsletterFigures,
  SubscriberExportLink,
  SubscriberList,
  SubscriberListSkeleton,
} from "@/components/admin/engagement/subscriber-list";
import { AdminPageHeader, StatGridSkeleton } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Newsletter",
};

/**
 * The newsletter list. The header is static; the export link shows only to a role that may export
 * (it reads the session and the URL), and the figures and the list read the session and the
 * database, so each streams in under its own <Suspense>.
 */
export default function AdminNewsletterPage({ searchParams }: PageProps<"/admin/newsletter">) {
  return (
    <>
      <AdminPageHeader
        section="newsletter"
        title="Newsletter"
        lead="Everyone who signed up in the footer, on the home page or at checkout."
        actions={
          <Suspense fallback={null}>
            <SubscriberExportLink searchParams={searchParams} />
          </Suspense>
        }
      />
      <Suspense fallback={<StatGridSkeleton tiles={3} columns={3} className="mb-10 lg:mb-12" />}>
        <NewsletterFigures />
      </Suspense>
      <Suspense fallback={<SubscriberListSkeleton />}>
        <SubscriberList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
