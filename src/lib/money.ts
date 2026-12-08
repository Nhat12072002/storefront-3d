import { STORE } from "@/config/store";

/** Integer amount in minor units (cents). All money in the app uses this representation. */
export type Money = number;

const CENTS_PER_UNIT = 100;
const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(currency: string, isWholeAmount: boolean): Intl.NumberFormat {
  const key = `${currency}:${isWholeAmount ? "whole" : "cents"}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(STORE.locale, {
      style: "currency",
      currency,
      minimumFractionDigits: isWholeAmount ? 0 : 2,
      maximumFractionDigits: isWholeAmount ? 0 : 2,
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

export interface FormatMoneyOptions {
  currency?: string;
  /** Drop ".00" for whole amounts ($349 instead of $349.00). Defaults to true. */
  trimZeroCents?: boolean;
}

/** Format integer cents as a localized currency string. */
export function formatMoney(cents: Money, options: FormatMoneyOptions = {}): string {
  const { currency = STORE.currency, trimZeroCents = true } = options;
  const isWholeAmount = trimZeroCents && cents % CENTS_PER_UNIT === 0;
  return getFormatter(currency, isWholeAmount).format(cents / CENTS_PER_UNIT);
}

/** Convert a decimal amount typed by a person ("349.5") to integer cents. Returns null when invalid. */
export function parseMoneyInput(input: string): Money | null {
  const normalized = input.trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * CENTS_PER_UNIT);
}

/** Cents → decimal string for form inputs ("349.50"). */
export function centsToDecimalString(cents: Money): string {
  return (cents / CENTS_PER_UNIT).toFixed(2);
}

/** Whole-percent discount between an original and a current price, or null when there is no discount. */
export function discountPercent(price: Money, compareAtPrice: Money | null | undefined): number | null {
  if (!compareAtPrice || compareAtPrice <= price) return null;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}
