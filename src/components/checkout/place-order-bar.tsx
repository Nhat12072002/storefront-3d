"use client";

import { AlertCircle, Lock } from "lucide-react";
import type { Ref } from "react";

import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { Price } from "@/components/ui/price";
import type { Money } from "@/lib/money";
import type { PaymentModeDTO } from "@/types/order";

/** What happens after the press, per payment provider. */
const AFTER_PRESS_NOTES: Record<PaymentModeDTO["provider"], string> = {
  DEMO: "Demo store: no card is asked for and no money moves.",
  STRIPE: "You confirm the payment on Stripe's secure page next.",
};

export interface PlaceOrderBarProps {
  grandTotal: Money;
  /** The total waits for a state or province (US, CA, AU) before tax can be added. */
  isTaxPending: boolean;
  isPending: boolean;
  isUpdatingQuote: boolean;
  paymentProvider: PaymentModeDTO["provider"];
  /** Form-level message of the last refused attempt (price changed, sold out, declined). */
  message: string | null;
  messageRef?: Ref<HTMLDivElement>;
}

/**
 * The end of the form: the total the order is placed for, the one primary action and the reason a
 * previous attempt was refused. The button is held while prices update, so the shopper never places
 * an order for a total they have not seen; while the order is placed it shows a spinner and ignores
 * further presses (Button's loading state).
 */
export function PlaceOrderBar({
  grandTotal,
  isTaxPending,
  isPending,
  isUpdatingQuote,
  paymentProvider,
  message,
  messageRef,
}: PlaceOrderBarProps) {
  return (
    <div className="flex flex-col gap-6 border-t border-line-strong pt-6">
      {message ? (
        <div
          ref={messageRef}
          tabIndex={-1}
          role="alert"
          className="flex items-start gap-3 border-l-2 border-error py-1 pl-4 text-small text-fg focus-visible:outline-offset-4"
        >
          <AlertCircle {...ICON_PROPS} className="mt-0.5 size-4 shrink-0 text-error" />
          <p>{message}</p>
        </div>
      ) : null}
      <div className="flex items-end justify-between gap-6">
        <div className="flex flex-col gap-1">
          <p className="type-label text-fg-muted">Total to pay</p>
          {isTaxPending ? <p className="text-caption text-fg-muted">Tax is added once you choose a state.</p> : null}
        </div>
        <Price
          amount={grandTotal}
          size="xl"
          className={isUpdatingQuote ? "opacity-45 transition-opacity duration-base" : "transition-opacity duration-base"}
        />
      </div>
      <Button
        type="submit"
        size="lg"
        className="w-full"
        isLoading={isPending}
        disabled={isUpdatingQuote}
        iconEnd={isPending ? undefined : <Lock {...ICON_PROPS} className="size-4" />}
      >
        {isPending ? "Placing your order" : "Place order"}
      </Button>
      <p className="text-center text-caption text-fg-muted">{AFTER_PRESS_NOTES[paymentProvider]}</p>
    </div>
  );
}
