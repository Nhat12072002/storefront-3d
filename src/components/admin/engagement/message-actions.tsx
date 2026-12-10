"use client";

import { startTransition, useEffect, useEffectEvent, useState, useTransition } from "react";

import { markMessageReadAction, setMessageStatusAction } from "@/actions/admin/engagement";
import { Button } from "@/components/ui/button";
import { toast, type ToastAction } from "@/components/ui/toast-store";
import { routes } from "@/config/routes";
import { ContactStatus } from "@/generated/prisma/enums";

const OFFLINE_MESSAGE = "The change could not be sent. Check your connection and try again.";

const BACK_TO_INBOX: ToastAction = { label: "Back to the inbox", href: routes.adminMessages() };

const TOGGLE_SLOT = "toggle";
const ARCHIVE_SLOT = "archive";

export interface MessageStatusActionsProps {
  messageId: string;
  status: ContactStatus;
}

/**
 * Read or unread, archive or restore. An archived message offers only its way back to the inbox,
 * where it returns as read: it has been opened.
 */
export function MessageStatusActions({ messageId, status }: MessageStatusActionsProps) {
  const [isPending, startStatusTransition] = useTransition();
  const [target, setTarget] = useState<ContactStatus | null>(null);

  const change = (next: ContactStatus) => {
    if (isPending) return;
    setTarget(next);
    startStatusTransition(async () => {
      try {
        const result = await setMessageStatusAction({ messageId, status: next });
        if (!result.ok) {
          toast({ tone: "error", title: result.error.message });
          return;
        }
        const action = next === ContactStatus.ARCHIVED ? BACK_TO_INBOX : undefined;
        toast({ tone: "success", title: result.message ?? "Message updated.", action });
      } catch {
        toast({ tone: "error", title: OFFLINE_MESSAGE });
      }
    });
  };

  const isLoading = (next: ContactStatus) => isPending && target === next;

  // "Archive" and "Restore to inbox" share one key, so the button that held the focus stays in the
  // page with its new label instead of being replaced (focus would fall back to <body>).
  if (status === ContactStatus.ARCHIVED) {
    return (
      <>
        <Button
          key={ARCHIVE_SLOT}
          variant="secondary"
          size="sm"
          isMagnetic={false}
          isLoading={isLoading(ContactStatus.READ)}
          onClick={() => change(ContactStatus.READ)}
        >
          Restore to inbox
        </Button>
      </>
    );
  }

  const toggle = status === ContactStatus.NEW ? ContactStatus.READ : ContactStatus.NEW;
  return (
    <>
      <Button
        key={TOGGLE_SLOT}
        variant="secondary"
        size="sm"
        isMagnetic={false}
        isLoading={isLoading(toggle)}
        onClick={() => change(toggle)}
      >
        {toggle === ContactStatus.READ ? "Mark as read" : "Mark as unread"}
      </Button>
      <Button
        key={ARCHIVE_SLOT}
        variant="secondary"
        size="sm"
        isMagnetic={false}
        isLoading={isLoading(ContactStatus.ARCHIVED)}
        onClick={() => change(ContactStatus.ARCHIVED)}
      >
        Archive
      </Button>
    </>
  );
}

export interface MarkReadOnViewProps {
  messageId: string;
  isNew: boolean;
}

/**
 * Opening a message marks it read, without a write on the GET that rendered it: once the page is on
 * screen this calls a Server Action, which also re-renders the route so the navigation's count drops.
 *
 * It runs when the page is shown, not when the status changes: the effect depends on the message
 * alone and reads `isNew` through an effect event. So "Mark as unread" holds while the admin stays on
 * the page, and coming back to the message later (a new visit, or the page shown again from the
 * history Next keeps mounted) marks it read again, as opening it should.
 */
export function MarkReadOnView({ messageId, isNew }: MarkReadOnViewProps) {
  const markIfNew = useEffectEvent(() => {
    if (!isNew) return;
    startTransition(async () => {
      try {
        const result = await markMessageReadAction(messageId);
        if (!result.ok) console.error("[admin] the message could not be marked read", result.error);
      } catch (error) {
        console.error("[admin] the message could not be marked read", error);
      }
    });
  });

  useEffect(() => {
    markIfNew();
  }, [messageId]);

  return null;
}
