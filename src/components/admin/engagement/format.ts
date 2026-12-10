/**
 * Dates and previews as the engagement pages print them. Dates arrive as ISO-8601 strings. Every
 * formatter is pinned to UTC, like the rest of the admin, so the server and the browser print the
 * same text and nobody mistakes a time for local time.
 */
import { STORE } from "@/config/store";

const TIME_ZONE = "UTC";

const DATE_FORMAT = new Intl.DateTimeFormat(STORE.locale, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: TIME_ZONE,
});

const TIME_FORMAT = new Intl.DateTimeFormat(STORE.locale, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TIME_ZONE,
});

const WHITESPACE_RUN = /\s+/g;

/** "Dec 7, 2026" */
export function formatAdminDate(iso: string): string {
  return DATE_FORMAT.format(new Date(iso));
}

/** "Dec 7, 2026 · 21:50 UTC" */
export function formatAdminDateTime(iso: string): string {
  const date = new Date(iso);
  return `${DATE_FORMAT.format(date)} · ${TIME_FORMAT.format(date)} ${TIME_ZONE}`;
}

/**
 * The start of a long text on one line, for a preview the CSS clamps. Cut between characters, never
 * inside one, so an emoji at the cut does not become a broken glyph; only the preview reaches the page.
 */
export function excerpt(text: string, length: number): string {
  return Array.from(text.replace(WHITESPACE_RUN, " ").trim()).slice(0, length).join("");
}
