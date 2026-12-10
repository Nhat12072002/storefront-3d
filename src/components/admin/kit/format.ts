/**
 * Figures as the admin prints them. Counts read like the drawings' figures: two digits at least
 * ("05"), grouped by thousands once they grow ("1,204"). Pure, safe on the server and the client.
 */
import { STORE } from "@/config/store";
import { padFigure } from "@/lib/utils";

const GROUPED = new Intl.NumberFormat(STORE.locale, { maximumFractionDigits: 0 });

/** Below this a count is zero-padded; from it on it is grouped. */
const GROUPING_FROM = 1000;

/** "05", "128", "1,204". */
export function formatCount(value: number): string {
  return value < GROUPING_FROM ? padFigure(value) : GROUPED.format(value);
}

/** "1 order", "12 orders": a count with its noun, for sentences and screen-reader text. */
export interface CountNoun {
  one: string;
  other: string;
}

export function formatCountNoun(value: number, noun: CountNoun): string {
  return `${GROUPED.format(value)} ${value === 1 ? noun.one : noun.other}`;
}
