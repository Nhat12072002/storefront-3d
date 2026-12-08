import { discountPercent, formatMoney, type Money } from "@/lib/money";
import { cn } from "@/lib/utils";

export type PriceSize = "sm" | "md" | "lg" | "xl";

export interface PriceProps {
  /** Price to pay, integer cents. */
  amount: Money;
  /** Original price, integer cents. Shown struck through only when higher than `amount`. */
  compareAt?: Money | null;
  /** Leading word for ranges ("From"). */
  prefix?: string;
  /** Appends the whole-percent saving ("−17%") after a sale price. */
  isDiscountShown?: boolean;
  size?: PriceSize;
  className?: string;
}

const SIZES: Record<PriceSize, string> = {
  sm: "text-small",
  md: "text-body",
  lg: "text-title-sm",
  xl: "text-title font-light",
};

/**
 * Money from integer cents, in tabular mono figures. A sale shows the compare-at price struck
 * through; screen readers hear "Sale price … Original price …" instead of two bare numbers.
 */
export function Price({ amount, compareAt, prefix, isDiscountShown = false, size = "md", className }: PriceProps) {
  const current = formatMoney(amount);
  const percent = discountPercent(amount, compareAt);
  const isSale = percent !== null && compareAt !== null && compareAt !== undefined;
  const lead = prefix ? `${prefix} ` : "";
  const spoken = isSale ? `${lead}Sale price ${current}. Original price ${formatMoney(compareAt)}.` : `${lead}${current}`;

  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2.5 text-fg", SIZES[size], className)}>
      <span className="sr-only">{spoken}</span>
      <span aria-hidden="true" className="inline-flex items-baseline gap-x-2.5">
        {prefix ? <span className="text-[0.8em] text-fg-muted">{prefix}</span> : null}
        <span className="type-figure">{current}</span>
        {isSale ? (
          <s className="type-figure text-[0.85em] text-fg-muted decoration-1">{formatMoney(compareAt)}</s>
        ) : null}
        {isSale && isDiscountShown ? (
          <span className="type-figure text-[0.85em] text-accent">−{percent}%</span>
        ) : null}
      </span>
    </span>
  );
}
