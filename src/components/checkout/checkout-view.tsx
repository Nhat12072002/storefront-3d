"use client";

import { Grid } from "@/components/ui/layout";
import type { CheckoutContextDTO } from "@/types/order";

import { CheckoutForm } from "./checkout-form";
import { CheckoutSummary } from "./checkout-summary";
import { useCheckoutQuote } from "./use-checkout-quote";

/**
 * Form and summary share one quote: the form changes it (address, method), the summary shows it.
 * Seven columns of form, one of air, four of summary; on phones the folded summary comes first.
 */
export function CheckoutView({ context }: { context: CheckoutContextDTO }) {
  const checkoutQuote = useCheckoutQuote(context.quote);

  return (
    <Grid className="gap-y-10">
      <CheckoutSummary
        quote={checkoutQuote.quote}
        isUpdating={checkoutQuote.isUpdating}
        className="col-span-4 md:col-span-8 lg:col-span-4 lg:col-start-9 lg:row-start-1"
      />
      <CheckoutForm
        context={context}
        checkoutQuote={checkoutQuote}
        className="col-span-4 md:col-span-8 lg:col-span-7 lg:col-start-1 lg:row-start-1"
      />
    </Grid>
  );
}
