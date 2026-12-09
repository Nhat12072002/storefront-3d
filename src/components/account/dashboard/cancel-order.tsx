"use client";

import { useRef, useState, useTransition } from "react";

import { cancelOrderAction } from "@/actions/orders";
import { FormNotice } from "@/components/account/form-notice";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast-store";
import { cn } from "@/lib/utils";

import { useCloseDialogsOnHide } from "./use-close-dialogs-on-hide";

const OFFLINE_MESSAGE = "The order could not be cancelled. Check your connection and try again.";

export interface CancelOrderProps {
  orderNumber: string;
  /** What happens to the money, in one sentence ("Nothing has been charged yet."). */
  paymentNote: string;
  className?: string;
}

/**
 * The way out of an order that nothing has been packed for yet (the page shows it only while
 * `canCustomerCancel` allows it). A dialog confirms first; once the order is cancelled the page
 * re-renders on the server (the action expires the orders tag) and this control leaves with it.
 */
export function CancelOrder({ orderNumber, paymentNote, className }: CancelOrderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const keepRef = useRef<HTMLButtonElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  useCloseDialogsOnHide(hostRef);

  const open = () => {
    setError(null);
    setIsOpen(true);
  };

  const confirm = () => {
    if (isPending) return;
    startTransition(async () => {
      try {
        const result = await cancelOrderAction({ orderNumber });
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        setIsOpen(false);
        toast({ tone: "success", title: result.message ?? `Order ${orderNumber} is cancelled.` });
      } catch {
        setError(OFFLINE_MESSAGE);
      }
    });
  };

  return (
    <div
      ref={hostRef}
      className={cn(
        "flex flex-col items-start gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8",
        className,
      )}
    >
      <p className="max-w-[48ch] text-small text-fg-muted">
        Nothing is packed yet, so this order can still be cancelled online.
      </p>
      <Button variant="secondary" size="sm" className="shrink-0" onClick={open}>
        Cancel order
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={(next) => {
          if (!isPending) setIsOpen(next);
        }}
        title={`Cancel order ${orderNumber}?`}
        description={`It stops here and its pieces go back on the shelf. ${paymentNote}`}
        size="sm"
        initialFocusRef={keepRef}
        footer={
          <>
            <Button ref={keepRef} variant="secondary" disabled={isPending} onClick={() => setIsOpen(false)}>
              Keep the order
            </Button>
            <Button isLoading={isPending} onClick={confirm}>
              Cancel order
            </Button>
          </>
        }
      >
        {error ? <FormNotice tone="error">{error}</FormNotice> : null}
      </Dialog>
    </div>
  );
}
