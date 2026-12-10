import type { Metadata } from "next";
import { Suspense } from "react";

import { MessageDetail, MessageDetailSkeleton } from "@/components/admin/engagement/message-detail";

export const metadata: Metadata = {
  title: "Message",
};

/**
 * One contact message. The id is a runtime param (messages are private, none is listed ahead of
 * time) and the message is request data, so both are read under the page's <Suspense>. Rendering it
 * writes nothing: the page marks it read from the browser once it is on screen.
 */
export default function AdminMessagePage({ params }: PageProps<"/admin/messages/[messageId]">) {
  return (
    <Suspense fallback={<MessageDetailSkeleton />}>
      <MessageDetail params={params} />
    </Suspense>
  );
}
