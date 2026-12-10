"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { FormNotice } from "@/components/account/form-notice";
import { Button } from "@/components/ui/button";
import type { ButtonSize, ButtonVariant } from "@/components/ui/button-styles";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast-store";
import type { ActionResult } from "@/types/action";

const OFFLINE_MESSAGE = "The change could not be sent. Check your connection and try again.";
const DONE_FALLBACK_MESSAGE = "Done.";

export interface ConfirmDialogProps {
  /** The button that opens the dialog: "Archive product". */
  triggerLabel: string;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  /** A lucide icon with ICON_PROPS, `size-4`. */
  triggerIcon?: ReactNode;
  triggerClassName?: string;
  /** A question naming the record: "Archive Okuri A1?". */
  title: string;
  /** What happens, and what stays as it is: one or two sentences. */
  description: ReactNode;
  /** Verb + object: "Archive product". */
  confirmLabel: string;
  /** The safe way out, focused when the dialog opens: "Keep it". */
  cancelLabel?: string;
  /**
   * The change, usually a Server Action bound to the record: `archiveProductAction.bind(null, id)`.
   * Expected refusals come back as `{ ok: false }` and show in the dialog.
   */
  action: () => Promise<ActionResult<unknown>>;
  /** The toast after success when the action returns no message. */
  successMessage?: string;
  /** Go here after success (the list, once the record is gone). Otherwise the page stays. */
  redirectTo?: string;
  /** More inside the dialog, between the description and the buttons. */
  children?: ReactNode;
}

/**
 * Asks before a destructive or hard-to-undo change. The safe choice holds the focus when it opens;
 * Escape and the backdrop close it unless the change is running; focus returns to the trigger. A
 * refusal stays in the dialog; success closes it, confirms in a toast and, if asked, moves on. It
 * closes when its page is hidden (Next keeps visited pages in a hidden Activity), so a modal left
 * open never makes the next page inert.
 */
export function ConfirmDialog({
  triggerLabel,
  triggerVariant = "secondary",
  triggerSize = "sm",
  triggerIcon,
  triggerClassName,
  title,
  description,
  confirmLabel,
  cancelLabel = "Keep it",
  action,
  successMessage,
  redirectTo,
  children,
}: ConfirmDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const hostRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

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
        const result = await action();
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        setIsOpen(false);
        toast({ tone: "success", title: result.message ?? successMessage ?? DONE_FALLBACK_MESSAGE });
        if (redirectTo) router.push(redirectTo);
      } catch {
        setError(OFFLINE_MESSAGE);
      }
    });
  };

  return (
    <div ref={hostRef} className="contents">
      <Button
        variant={triggerVariant}
        size={triggerSize}
        iconStart={triggerIcon}
        isMagnetic={false}
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className={triggerClassName}
      >
        {triggerLabel}
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={(next) => (next ? setIsOpen(true) : close())}
        title={title}
        description={description}
        size="sm"
        initialFocusRef={cancelRef}
        footer={
          <>
            <Button ref={cancelRef} variant="secondary" size="sm" isMagnetic={false} disabled={isPending} onClick={close}>
              {cancelLabel}
            </Button>
            <Button size="sm" isMagnetic={false} isLoading={isPending} onClick={confirm}>
              {confirmLabel}
            </Button>
          </>
        }
      >
        {children || error ? (
          <div className="flex flex-col gap-4">
            {children}
            {error ? <FormNotice tone="error">{error}</FormNotice> : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
