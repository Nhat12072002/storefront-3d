/**
 * Copy of the help desk pages: order tracking and the contact form. Store facts (hours, email, the
 * order number prefix) come from STORE, so the copy follows the configuration.
 */
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";
import type { ContactTopic } from "@/lib/validation/engagement";

import { keepRangesTogether, type ContentLink } from "./facts";

/** A numbered note beside a form, like the notes on a drawing. */
export interface SupportNote {
  title: string;
  body: string;
  link?: ContentLink;
}

/** An order number as the forms show it in placeholders and hints: "SOT-7K4P2Q". */
export const EXAMPLE_ORDER_NUMBER = `${STORE.orderNumberPrefix}-7K4P2Q`;

export const TRACK_ORDER_COPY = {
  title: "Track an order",
  lead: "Enter the order number from your confirmation email and the email address you ordered with.",
} as const;

export const TRACK_ORDER_NOTES: readonly SupportNote[] = [
  {
    title: "The order number",
    body: `It starts with ${STORE.orderNumberPrefix}- and is on the confirmation page and in the confirmation email.`,
  },
  {
    title: "Ordered with an account?",
    body: "Every order is in your account, with its items, its totals and where it is now.",
    link: { label: "Your orders", href: routes.accountOrders() },
  },
  {
    title: "No email?",
    body: "This demo store may write its emails to a log instead of sending them. If the number is lost, write to us from the address you ordered with.",
    link: { label: "Write about an order", href: `${routes.contact()}?topic=order` },
  },
];

export const CONTACT_COPY = {
  title: "Write to the studio",
  lead: "A question about an order, advice before you buy, a return. Every message is read by the people who chose the pieces.",
  /** When replies come. The store has not published a reply time, so the note keeps to its hours. */
  responseNote: `We read messages during studio hours, ${keepRangesTogether(STORE.studio.hours)}, in the order they arrive.`,
} as const;

/** A line under each topic of the contact form, saying what it covers. */
export const CONTACT_TOPIC_NOTES: Readonly<Record<ContactTopic, string>> = {
  order: "Where it is, a change or a problem",
  product: "Which piece, and what it pairs with",
  returns: "Sending something back, or a fault",
  other: "Anything the other three do not cover",
};

/** Where to look before writing: the answers most messages ask for. */
export const SELF_SERVICE_LINKS: readonly ContentLink[] = [
  { label: "Questions and answers", href: routes.faq() },
  { label: "Track an order", href: routes.trackOrder() },
  { label: "Returns and warranty", href: routes.policy("returns") },
];
