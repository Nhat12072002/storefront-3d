"use client";

import { useRef } from "react";

import { removeNewsletterSubscriberAction } from "@/actions/admin/engagement";
import { ConfirmDialog } from "@/components/admin/kit/confirm-dialog";
import { focusWhenSettled } from "@/components/admin/kit/focus";

import { SUBSCRIBERS_EMPTY_ID } from "./subscriber-focus";

/** Marks each row's action group, so the focus can find the row that took a removed one's place. */
const GROUP_SELECTOR = "[data-subscriber-actions]";

function rowGroups(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(GROUP_SELECTOR));
}

export interface RemoveSubscriberProps {
  subscriberId: string;
  email: string;
}

/**
 * Removal asks first: it cannot be undone. The group is named after the address it acts on. Once the
 * row has left the list, the focus moves to the row that took its place (or the one above it, or the
 * empty list), instead of falling back to <body> with the trigger the dialog would return it to.
 */
export function RemoveSubscriber({ subscriberId, email }: RemoveSubscriberProps) {
  const groupRef = useRef<HTMLDivElement>(null);

  const remove = async () => {
    const group = groupRef.current;
    const index = group ? rowGroups().indexOf(group) : -1;
    const result = await removeNewsletterSubscriberAction(subscriberId);
    if (result.ok && group) {
      focusWhenSettled(
        () => {
          const groups = rowGroups();
          return groups[index] ?? groups[index - 1] ?? document.getElementById(SUBSCRIBERS_EMPTY_ID);
        },
        { isSettled: () => !group.isConnected, onlyIfLost: true },
      );
    }
    return result;
  };

  return (
    <div
      ref={groupRef}
      role="group"
      aria-label={email}
      tabIndex={-1}
      data-subscriber-actions=""
      className="rounded-xs focus-visible:outline-offset-2"
    >
      <ConfirmDialog
        triggerLabel="Remove"
        triggerVariant="ghost"
        title="Remove this subscriber?"
        description={`${email} comes off the list for good, with its sign-up date and source. If it signs up again, it joins as a new subscriber.`}
        confirmLabel="Remove subscriber"
        action={remove}
      />
    </div>
  );
}
