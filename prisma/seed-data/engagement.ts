/**
 * Messages sent through the contact form. Some come from customers about a real seeded order (the
 * builder picks the order and dates the message from it); the others come from visitors.
 */
import type { ContactStatus } from "@/generated/prisma/enums";
import type { ContactTopic } from "@/lib/validation/engagement";

/** Which seeded order a customer writes about, and so when the message was sent. */
export type ContactOrderLink =
  | "in-transit" // tracking has not moved: sent a few hours before seeding
  | "recent-order" // a request added soon after placing the order
  | "delivered-headphones" // a warranty question weeks after delivery
  | "returned"; // asks how to return, days after delivery

export type SeedContactMessage = {
  key: string;
  topic: ContactTopic;
  status: ContactStatus;
  author: { order: ContactOrderLink } | { visitorDaysAgo: number };
  message: string;
};

export const CONTACT_MESSAGES: readonly SeedContactMessage[] = [
  {
    key: "tracking-stalled",
    topic: "order",
    status: "NEW",
    author: { order: "in-transit" },
    message:
      "Hello, the tracking for my order has not changed for two days. Could you check whether the parcel is still moving? Thank you.",
  },
  {
    key: "flight-comfort",
    topic: "product",
    status: "NEW",
    author: { visitorDaysAgo: 1 },
    message:
      "I am choosing between the Sotto One and the Calder Drift for long flights. Which is more comfortable with glasses? I wear them for eight hours or more.",
  },
  {
    key: "gift-cards",
    topic: "other",
    status: "NEW",
    author: { visitorDaysAgo: 2 },
    message: "Do you sell gift cards? I would like to give one for a birthday next month.",
  },
  {
    key: "cushion-warranty",
    topic: "returns",
    status: "READ",
    author: { order: "delivered-headphones" },
    message:
      "One ear cushion on my headphones has started to come away at the seam. Is that covered by the warranty, and do you need photos?",
  },
  {
    key: "courier-note",
    topic: "order",
    status: "READ",
    author: { order: "recent-order" },
    message:
      "Could you add a note for the courier to leave the parcel with the concierge? I forgot to add it at checkout.",
  },
  {
    key: "valve-amp-question",
    topic: "product",
    status: "READ",
    author: { visitorDaysAgo: 12 },
    message:
      "Would the Okuri Hikari drive speakers rated at 86 dB in a room of about 20 square metres? I mostly listen to jazz at moderate volume.",
  },
  {
    key: "return-label",
    topic: "returns",
    status: "ARCHIVED",
    author: { order: "returned" },
    message:
      "I would like to return the order I received this week. It is more than I need for my room. How do I get a return label?",
  },
  {
    key: "review-sample",
    topic: "other",
    status: "ARCHIVED",
    author: { visitorDaysAgo: 80 },
    message: "I write for a small audio blog and would like to review the Okuri TT-1. Do you lend review samples?",
  },
];
