"use client";

import { Info } from "lucide-react";

import { ICON_PROPS } from "@/components/ui/icon";
import { Price } from "@/components/ui/price";
import { RadioCard, RadioGroup } from "@/components/ui/radio";
import { Spinner } from "@/components/ui/spinner";
import { formatMoney } from "@/lib/money";
import type { ShippingMethodDTO } from "@/types/cart";

export interface ShippingOptionsProps {
  methods: readonly ShippingMethodDTO[];
  /** The method the quote is priced with. */
  selectedCode: string | null;
  onSelect: (code: string) => void;
  /** True while the server reprices for a new address or method. */
  isUpdating: boolean;
  hasDestination: boolean;
  error?: string | null;
  /** A sentence from the server about the last change ("That method does not deliver to …"). */
  notice?: string | null;
}

/** "Free" with the list price struck through, or the price to pay. */
function MethodPrice({ method }: { method: ShippingMethodDTO }) {
  if (!method.isFree) return <Price amount={method.price} size="sm" />;
  if (method.basePrice <= 0) return <span className="type-figure text-accent">Free</span>;
  const listPrice = formatMoney(method.basePrice);
  return (
    <span className="inline-flex items-baseline gap-2">
      <span className="sr-only">Free, usually {listPrice}</span>
      <span aria-hidden="true" className="type-figure text-accent">
        Free
      </span>
      <s aria-hidden="true" className="type-figure text-caption text-fg-muted decoration-1">
        {listPrice}
      </s>
    </span>
  );
}

function EmptyMessage({ hasDestination }: { hasDestination: boolean }) {
  return (
    <p className="flex items-start gap-3 border border-line p-4 text-small text-fg-muted">
      <Info {...ICON_PROPS} className="mt-0.5 size-4 shrink-0" />
      {hasDestination
        ? "No shipping method delivers to this address yet. Choose another country."
        : "Choose a country above to see delivery options and dates."}
    </p>
  );
}

/**
 * The shipping methods that deliver to the address, with arrival dates and prices from the server.
 * Choosing one reprices the order; while that runs, a quiet status says so (and is announced).
 */
export function ShippingOptions({ methods, selectedCode, onSelect, isUpdating, hasDestination, error, notice }: ShippingOptionsProps) {
  return (
    <div className="flex flex-col gap-4">
      {methods.length === 0 ? (
        <EmptyMessage hasDestination={hasDestination} />
      ) : (
        <RadioGroup legend="Shipping method" isLegendHidden error={error}>
          <div className="flex flex-col gap-3">
            {methods.map((method) => (
              <RadioCard
                key={method.code}
                name="shippingMethodCode"
                value={method.code}
                checked={method.code === selectedCode}
                onChange={() => onSelect(method.code)}
                title={method.name}
                description={`${method.etaLabel}. ${method.description}`}
                aside={<MethodPrice method={method} />}
              />
            ))}
          </div>
        </RadioGroup>
      )}
      <p role="status" className="flex min-h-5 items-center gap-2 text-caption text-fg-muted">
        {isUpdating ? (
          <>
            <Spinner className="size-3.5" />
            Updating prices for this address
          </>
        ) : (
          notice
        )}
      </p>
    </div>
  );
}
