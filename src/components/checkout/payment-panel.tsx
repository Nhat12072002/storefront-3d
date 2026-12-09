import { ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ICON_PROPS } from "@/components/ui/icon";
import type { PaymentModeDTO } from "@/types/order";

/**
 * The payment step says exactly what will happen: for the demo provider that no card is asked for
 * and no money moves; for Stripe that the shopper finishes on Stripe's page. The words come from the
 * server (`getPaymentMode`), so the page can never claim a mode that is not configured.
 */
export function PaymentPanel({ mode }: { mode: PaymentModeDTO }) {
  return (
    <div className="flex gap-4 rounded-xs border border-accent-line p-5 md:gap-5 md:p-6">
      <ShieldCheck {...ICON_PROPS} className="mt-0.5 size-5 shrink-0 text-accent" />
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-body font-medium text-fg">{mode.label}</p>
          {mode.isTestMode ? <Badge tone="accent">Test mode</Badge> : null}
        </div>
        <p className="max-w-[60ch] text-small text-fg-muted">{mode.description}</p>
      </div>
    </div>
  );
}
