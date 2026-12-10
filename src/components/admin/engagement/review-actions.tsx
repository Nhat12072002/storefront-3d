"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { setReviewStatusAction } from "@/actions/admin/engagement";
import { FormNotice } from "@/components/account/form-notice";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ReviewStatus } from "@/generated/prisma/enums";

import { REVIEW_OFFLINE_MESSAGE, sendReviewStatus, showReviewNote } from "./review-note";

export interface ReviewActionsProps {
  reviewId: string;
  status: ReviewStatus;
  /** Names the review in the group's label and the dialog: "Great buds, the case scratches easily". */
  title: string;
  /** The product has a store page: the dialog then speaks of taking the review off it. */
  isInStore: boolean;
}

/**
 * Asks before rejecting: it takes a published review out of the store. Built on the plain Dialog
 * rather than the kit's ConfirmDialog because the outcome goes to the moderation note, not a toast.
 * A refusal stays in the dialog. Like ConfirmDialog, it closes when its page is hidden (Next keeps
 * visited pages in a hidden Activity), so a modal left open never makes the next page inert.
 */
function RejectReview({ reviewId, status, title, isInStore }: ReviewActionsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    return () => {
      host?.querySelectorAll("dialog").forEach((dialog) => {
        if (dialog.open) dialog.close();
      });
    };
  }, []);

  const close = () => {
    if (isPending) return;
    setError(null);
    setIsOpen(false);
  };

  const confirm = () => {
    if (isPending) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await setReviewStatusAction({ reviewId, status: ReviewStatus.REJECTED });
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        setIsOpen(false);
        showReviewNote({ tone: "success", message: result.message ?? "Review rejected." });
      } catch {
        setError(REVIEW_OFFLINE_MESSAGE);
      }
    });
  };

  const description =
    status === ReviewStatus.PUBLISHED && isInStore
      ? `“${title}” comes off the product page and stops counting toward the product’s rating. You can publish it again later.`
      : status === ReviewStatus.PUBLISHED
        ? `“${title}” stops counting toward the product’s rating. You can publish it again later.`
        : `“${title}” stays out of the store and out of the product’s rating. You can publish it later.`;

  return (
    <div ref={hostRef} className="contents">
      <Button variant="ghost" size="sm" isMagnetic={false} aria-haspopup="dialog" onClick={() => setIsOpen(true)}>
        Reject
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={(next) => (next ? setIsOpen(true) : close())}
        title="Reject this review?"
        description={description}
        size="sm"
        initialFocusRef={cancelRef}
        footer={
          <>
            <Button ref={cancelRef} variant="secondary" size="sm" isMagnetic={false} disabled={isPending} onClick={close}>
              Keep it
            </Button>
            <Button size="sm" isMagnetic={false} isLoading={isPending} onClick={confirm}>
              Reject review
            </Button>
          </>
        }
      >
        {error ? <FormNotice tone="error">{error}</FormNotice> : null}
      </Dialog>
    </div>
  );
}

/**
 * The moderation buttons of one review: the two statuses it does not have, in a fixed order
 * (publish, back to pending, reject). Every outcome goes to the moderation note above the table,
 * which takes the focus: the button pressed is gone after the re-render (the row shows its new
 * status, and in the queue it moves down or off the page). Publish and back to pending offer their
 * undo there. The group is named after the review, so the buttons are not just "Publish" twenty
 * times over to a screen reader.
 */
export function ReviewActions(props: ReviewActionsProps) {
  const { reviewId, status, title } = props;
  const [isPending, startRowTransition] = useTransition();
  const [target, setTarget] = useState<ReviewStatus | null>(null);

  const change = (next: ReviewStatus) => {
    if (isPending) return;
    setTarget(next);
    startRowTransition(() => sendReviewStatus({ reviewId, status: next }, true));
  };

  return (
    <div role="group" aria-label={`Moderate “${title}”`} className="flex items-center gap-1">
      {status !== ReviewStatus.PUBLISHED ? (
        <Button
          variant="secondary"
          size="sm"
          isMagnetic={false}
          isLoading={isPending && target === ReviewStatus.PUBLISHED}
          onClick={() => change(ReviewStatus.PUBLISHED)}
        >
          Publish
        </Button>
      ) : null}
      {status !== ReviewStatus.PENDING ? (
        <Button
          variant="ghost"
          size="sm"
          isMagnetic={false}
          isLoading={isPending && target === ReviewStatus.PENDING}
          onClick={() => change(ReviewStatus.PENDING)}
        >
          Back to pending
        </Button>
      ) : null}
      {status !== ReviewStatus.REJECTED ? <RejectReview {...props} /> : null}
    </div>
  );
}
