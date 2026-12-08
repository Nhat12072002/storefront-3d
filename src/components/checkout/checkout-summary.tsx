"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import { ICON_PROPS } from "@/components/ui/icon";
import { Price } from "@/components/ui/price";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";
import type { CartQuoteDTO } from "@/types/cart";

import { SummaryLines } from "./summary-lines";
import { SummaryTotals } from "./summary-totals";

export interface CheckoutSummaryProps {
  quote: CartQuoteDTO;
  isUpdating: boolean;
  className?: string;
}

function itemCountLabel(count: number): string {
  return `${count} ${count === 1 ? "item" : "items"}`;
}

/**
 * The order summary beside the form: on a surface panel that stays in view on desktop (sticky), and
 * folded behind a bar with the total on phones, so the form comes first there. The totals are the
 * server's quote for the address in the form.
 */
export function CheckoutSummary({ quote, isUpdating, className }: CheckoutSummaryProps) {
  const [isOpen, setIsOpen] = useState(false);
  const contentId = useId();
  const titleId = useId();
  const { cart, totals } = quote;

  return (
    <aside aria-labelledby={titleId} className={cn("lg:sticky lg:top-8 lg:self-start", className)}>
      <div className="ground-surface rounded-xs">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={contentId}
          onClick={() => setIsOpen((open) => !open)}
          className="flex min-h-15 w-full items-center justify-between gap-4 px-5 text-left transition-colors duration-base hover:bg-fg/8 lg:hidden"
        >
          <span className="flex items-center gap-2 text-small font-medium">
            {isOpen ? "Hide order summary" : "Show order summary"}
            <ChevronDown
              {...ICON_PROPS}
              className={cn("size-4 transition-transform duration-base ease-out", isOpen && "rotate-180")}
            />
          </span>
          <Price amount={totals.grandTotal} size="md" />
        </button>
        <div id={contentId} className={cn(isOpen ? "block" : "hidden", "border-t border-line px-5 pt-5 pb-6 lg:block lg:border-t-0 lg:p-8")}>
          <div className="mb-6 flex items-baseline justify-between gap-4">
            <h2 id={titleId} className="type-label text-fg">
              Order summary <span className="type-figure text-fg-muted">· {itemCountLabel(totals.itemCount)}</span>
            </h2>
            <Link
              href={routes.cart()}
              className="inline-flex min-h-11 items-center text-small text-fg-muted underline decoration-current/35 underline-offset-[0.22em] transition-colors duration-base hover:text-fg hover:decoration-current"
            >
              Edit cart
            </Link>
          </div>
          <SummaryLines lines={cart.lines} />
          <div className="mt-6 border-t border-line pt-6">
            <SummaryTotals totals={totals} coupon={cart.coupon} isUpdating={isUpdating} />
          </div>
        </div>
      </div>
    </aside>
  );
}
