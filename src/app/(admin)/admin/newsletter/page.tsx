import type { Metadata } from "next";
import { Suspense } from "react";

import {
  NewsletterFigures,
  SubscriberExportLink,
  SubscriberExportLinkSkeleton,
  SubscriberList,
  SubscriberListSkeleton,
} from "@/components/admin/engagement/subscriber-list";
import { AdminPageHeader, StatGridSkeleton } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Newsletter",
};

/**
 * The newsletter list. The header is static; the export link reads the URL, the figures and the list
 * read the session and the database, so each streams in under its own <Suspense>.
 */
export default function AdminNewsletterPage({ searchParams }: PageProps<"/admin/newsletter">) {
  return (
    <>
      <AdminPageHeader
        section="newsletter"
        title="Newsletter"
        lead="Everyone who signed up in the footer, on the home page or at checkout. The export follows the search and filters below."
        actions={
          <Suspense fallback={<SubscriberExportLinkSkeleton />}>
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
