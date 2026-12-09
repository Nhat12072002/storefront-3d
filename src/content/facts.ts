/**
 * The facts the help pages are written from, and the wording helpers that turn them into prose.
 *
 * Copy in src/content never restates a price, a delivery time or a policy: it reads STORE and
 * POLICIES (src/config/store.ts) and the shipping methods checkout charges, which the page reads from
 * the database and hands in as `HelpFacts`. Pure and client-safe.
 */
import { SHIPPING_COUNTRIES, STORE } from "@/config/store";
import { ALL_COUNTRIES } from "@/domain/shipping";
import { formatMoney, type Money } from "@/lib/money";

/** A link inside help copy, built with routes.*. */
export interface ContentLink {
  label: string;
  href: string;
}

/** One shipping method as the help pages describe it: the fields checkout prices it with. */
export interface ShippingMethodFacts {
  code: string;
  name: string;
  description: string;
  price: Money;
  /** Free from this discounted subtotal; null when the method is never free. */
  freeOver: Money | null;
  minDays: number;
  maxDays: number;
  /** ISO codes, or [ALL_COUNTRIES] for everywhere the store ships. */
  countries: readonly string[];
}

/** What the database knows that the copy needs. */
export interface HelpFacts {
  shippingMethods: readonly ShippingMethodFacts[];
}

/** Countries whose English name takes "the" inside a sentence ("ships to the Netherlands"). */
const NAMES_WITH_ARTICLE: ReadonlySet<string> = new Set(["US", "GB", "NL"]);

/** "a, b and c": the list style of the copy (no serial comma). */
export function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** A price as the copy prints it: "$8", "$150", "$12.50". */
export function formatPrice(amount: Money): string {
  return formatMoney(amount);
}

/** Display name of a country the store ships to, or the code itself. */
export function countryName(code: string): string {
  return SHIPPING_COUNTRIES.find((country) => country.code === code)?.name ?? code;
}

/** The name as it reads inside a sentence: "the United Kingdom", "Denmark". */
function countryInProse(code: string): string {
  const name = countryName(code);
  return NAMES_WITH_ARTICLE.has(code) ? `the ${name}` : name;
}

/** Position of a country in the store's own list, so every list of countries reads in one order. */
function storeOrder(code: string): number {
  const position = SHIPPING_COUNTRIES.findIndex((country) => country.code === code);
  return position === -1 ? SHIPPING_COUNTRIES.length : position;
}

/** True when the method reaches every country the store ships to. */
export function shipsEverywhere(method: Pick<ShippingMethodFacts, "countries">): boolean {
  return method.countries.includes(ALL_COUNTRIES);
}

/** The countries a method reaches, in the store's order: "the United States, Germany and Denmark". */
export function destinationsInProse(method: Pick<ShippingMethodFacts, "countries">): string {
  if (shipsEverywhere(method)) return "every country we ship to";
  const codes = [...method.countries].sort((first, second) => storeOrder(first) - storeOrder(second));
  return joinWords(codes.map(countryInProse));
}

/** Short form for tables: "All 12 countries" or "6 countries". */
export function destinationsShort(method: Pick<ShippingMethodFacts, "countries">): string {
  if (shipsEverywhere(method)) return `All ${SHIPPING_COUNTRIES.length} countries`;
  const count = method.countries.length;
  return count === 1 ? countryName(method.countries[0] ?? "") : `${count} countries`;
}

/** "1 day", "3 to 6 days". */
export function deliveryDays(method: Pick<ShippingMethodFacts, "minDays" | "maxDays">): string {
  const { minDays, maxDays } = method;
  if (minDays === maxDays) return minDays === 1 ? "1 day" : `${minDays} days`;
  return `${minDays} to ${maxDays} days`;
}

/** "1 day", "3–6 days": the same span with an en dash, for tables and labels. */
export function deliveryDaysShort(method: Pick<ShippingMethodFacts, "minDays" | "maxDays">): string {
  const { minDays, maxDays } = method;
  if (minDays === maxDays) return minDays === 1 ? "1 day" : `${minDays} days`;
  return `${minDays}–${maxDays} days`;
}

/** "Standard: $8, free on orders of $150 or more after discounts." */
export function priceLine(method: ShippingMethodFacts): string {
  const price = `${method.name}: ${formatPrice(method.price)}`;
  if (method.freeOver === null) return `${price}.`;
  return `${price}, free on orders of ${formatPrice(method.freeOver)} or more after discounts.`;
}

/** "Standard: 3 to 6 days, to every country we ship to." */
export function deliveryLine(method: ShippingMethodFacts): string {
  return `${method.name}: ${deliveryDays(method)}, to ${destinationsInProse(method)}.`;
}

/** The names of every country the store ships to, in its own order. */
export function shippingCountryNames(): string[] {
  return SHIPPING_COUNTRIES.map((country) => country.name);
}

/** Word joiners around each en dash, so a range ("9:00–17:00", "Mon–Fri") never breaks across lines. */
export function keepRangesTogether(text: string): string {
  return text.replaceAll("\u2013", "\u2060\u2013\u2060");
}

/** Pinned to UTC so the server and the browser print the same day for a date-only ISO string. */
const DOCUMENT_DATE = new Intl.DateTimeFormat(STORE.locale, {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "December 1, 2026", for a date written as "2026-12-01". */
export function formatDocumentDate(isoDate: string): string {
  return DOCUMENT_DATE.format(new Date(`${isoDate}T00:00:00Z`));
}
