/**
 * Price rules. A variant may override the product's base price and its compare-at ("was") price;
 * everything the storefront shows or filters on is the resulting effective price.
 */
import { discountPercent, type Money } from "@/lib/money";

/** Product-level prices that variants fall back to. */
export interface ProductPricing {
  basePrice: Money;
  compareAtPrice: Money | null;
}

/** Variant-level overrides; null means "use the product's value". */
export interface VariantPricing {
  price: Money | null;
  compareAtPrice: Money | null;
}

export interface EffectivePrice {
  price: Money;
  /** Original price when the variant is discounted, else null. */
  compareAtPrice: Money | null;
}

export interface PriceSummary extends EffectivePrice {
  /** Whole percent off the summarised price, or null when it is not discounted. */
  discountPercent: number | null;
  /** True when the variants do not all cost the same. */
  hasPriceRange: boolean;
}

/** A compare-at price only counts when it is higher than the price actually charged. */
export function getEffectivePrice(variant: VariantPricing, product: ProductPricing): EffectivePrice {
  const price = variant.price ?? product.basePrice;
  const original = variant.compareAtPrice ?? product.compareAtPrice;
  return { price, compareAtPrice: original !== null && original > price ? original : null };
}

/**
 * Card-level price: the cheapest variant (the first one in variant order when several tie),
 * with that variant's own discount. Returns null when there are no prices to summarise.
 */
export function summarizePrices(prices: readonly EffectivePrice[]): PriceSummary | null {
  const [first, ...rest] = prices;
  if (!first) return null;
  const lowest = rest.reduce((best, candidate) => (candidate.price < best.price ? candidate : best), first);
  return {
    price: lowest.price,
    compareAtPrice: lowest.compareAtPrice,
    discountPercent: discountPercent(lowest.price, lowest.compareAtPrice),
    hasPriceRange: prices.some((candidate) => candidate.price !== lowest.price),
  };
}
