/**
 * Date wording for orders. Dates arrive as ISO-8601 strings in the DTOs.
 *
 * Every formatter is pinned to UTC, like the delivery estimates in src/domain/shipping.ts, so the server
 * and the browser print the same text (no hydration mismatch) and the dates agree with the estimate
 * labels. Times carry the "UTC" suffix so nobody mistakes them for local time.
 */
import { STORE } from "@/config/store";

const TIME_ZONE = "UTC";

const DATE_FORMAT = new Intl.DateTimeFormat(STORE.locale, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: TIME_ZONE,
});

const SHORT_DATE_FORMAT = new Intl.DateTimeFormat(STORE.locale, {
  day: "numeric",
  month: "short",
  timeZone: TIME_ZONE,
});

const TIME_FORMAT = new Intl.DateTimeFormat(STORE.locale, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TIME_ZONE,
});

/** "Dec 7, 2026" */
export function formatOrderDate(iso: string): string {
  return DATE_FORMAT.format(new Date(iso));
}

/** "Dec 7": for timelines, where the year is already on the page. */
export function formatShortDate(iso: string): string {
  return SHORT_DATE_FORMAT.format(new Date(iso));
}

/** "Dec 7, 2026 · 21:50 UTC" */
export function formatOrderDateTime(iso: string): string {
  const date = new Date(iso);
  return `${DATE_FORMAT.format(date)} · ${TIME_FORMAT.format(date)} ${TIME_ZONE}`;
}

/** "1 item", "3 items" */
export function formatItemCount(count: number): string {
  return count === 1 ? "1 item" : `${count} items`;
}
