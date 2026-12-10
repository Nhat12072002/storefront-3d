import type { ReactNode } from "react";

import { Price } from "@/components/ui/price";
import { formatMoney, type Money } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { AppliedCouponDTO, CartTotalsDTO } from "@/types/cart";

export interface SummaryTotalsProps {
  totals: CartTotalsDTO;
  coupon: AppliedCouponDTO | null;
  /** Dims the figures while the server reprices. */
  isUpdating?: boolean;
}

function Row({ term, children, className }: { term: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", className)}>
      <dt className="text-small text-fg-muted">{term}</dt>
      <dd className="text-right text-small text-fg">{children}</dd>
    </div>
  );
}

interface MaybeMoneyProps {
  amount: Money | null;
  /** Shown while the amount waits for the address. */
  pending: string;
  /** Shown instead of a zero ("Free" for shipping). */
  zeroLabel?: string;
}

function MaybeMoney({ amount, pending, zeroLabel }: MaybeMoneyProps) {
  if (amount === null) return <span className="text-caption text-fg-muted">{pending}</span>;
  if (amount === 0 && zeroLabel) return <span className="type-figure">{zeroLabel}</span>;
  return <Price amount={amount} size="sm" />;
}

/**
 * Subtotal, discount, shipping, tax and total, as the server priced them. Parts that wait for the
 * address say so instead of showing a zero.
 */
export function SummaryTotals({ totals, coupon, isUpdating = false }: SummaryTotalsProps) {
  return (
    <dl
      aria-busy={isUpdating || undefined}
      className={cn("flex flex-col gap-3 transition-opacity duration-base", isUpdating && "opacity-45")}
    >
      <Row term="Subtotal">
        <Price amount={totals.subtotal} size="sm" />
      </Row>
      {totals.discountTotal > 0 ? (
        <Row term={coupon ? `Discount (${coupon.code})` : "Discount"}>
          <span className="type-figure text-accent">−{formatMoney(totals.discountTotal)}</span>
        </Row>
      ) : null}
      <Row term="Shipping">
        <MaybeMoney amount={totals.shippingTotal} pending="Added with the address" zeroLabel="Free" />
      </Row>
      <Row term="Tax">
        <MaybeMoney amount={totals.taxTotal} pending="Added with the address" />
      </Row>
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-line-strong pt-4">
        <dt className="text-body font-medium text-fg">Total</dt>
        <dd>
          <Price amount={totals.grandTotal} size="lg" />
        </dd>
      </div>
    </dl>
  );
}
