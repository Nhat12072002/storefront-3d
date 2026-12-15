import type { Metadata } from "next";
import { Suspense } from "react";

import { MessageList, MessageListSkeleton, NewMessagesMeta } from "@/components/admin/engagement/message-list";
import { AdminPageHeader } from "@/components/admin/kit";

export const metadata: Metadata = {
  title: "Messages",
};

/**
 * The contact inbox. The header is static; the unread count and the list read the session and the
 * database, so each streams in under its own <Suspense>.
 */
export default function AdminMessagesPage({ searchParams }: PageProps<"/admin/messages">) {
  return (
    <>
      <AdminPageHeader
        section="messages"
        title="Messages"
        meta={
          <Suspense fallback={null}>
            <NewMessagesMeta />
          </Suspense>
        }
        lead="What customers send through the contact form. Opening a new message marks it read for those who handle messages; archive it once it is answered."
      />
      <Suspense fallback={<MessageListSkeleton />}>
        <MessageList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
