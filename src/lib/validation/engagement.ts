/**
 * Validation for the newsletter and contact forms, shared by the forms (field names, option lists,
 * native constraints), the Server Actions and the engagement service.
 */
import { z } from "zod";

import { STORE } from "@/config/store";
import type { ActionErrorCode, FormState } from "@/types/action";

/**
 * Name of the honeypot input both forms carry. People never see it (it is visually hidden and out
 * of the tab order); bots that fill every field give themselves away.
 */
export const HONEYPOT_FIELD = "website";

/** Where a newsletter sign-up came from. */
export const NEWSLETTER_SOURCES = ["footer", "home", "checkout"] as const;
export type NewsletterSource = (typeof NEWSLETTER_SOURCES)[number];

export const CONTACT_TOPICS = [
  { value: "order", label: "An order" },
  { value: "product", label: "Product advice" },
  { value: "returns", label: "Returns and warranty" },
  { value: "other", label: "Something else" },
] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number]["value"];

export const CONTACT_NAME_MIN_LENGTH = 2;
export const CONTACT_NAME_MAX_LENGTH = 80;
export const CONTACT_MESSAGE_MIN_LENGTH = 10;
export const CONTACT_MESSAGE_MAX_LENGTH = 2000;

/** Longest address the email standards allow. */
const EMAIL_MAX_LENGTH = 254;
const ORDER_NUMBER_MAX_LENGTH = 24;
const ORDER_NUMBER_PATTERN = /^[A-Za-z0-9-]+$/;
const ORDER_NUMBER_MESSAGE = `Enter the order number from your confirmation email, for example ${STORE.orderNumberPrefix}-7K4P2Q`;
const WHITESPACE_RUN = /\s+/g;

const CONTACT_TOPIC_VALUES = CONTACT_TOPICS.map((topic) => topic.value);

/** Addresses are stored lowercase (see prisma/schema.prisma), so they are lowercased before validation. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address").max(EMAIL_MAX_LENGTH, "Enter a valid email address"));

export const newsletterSchema = z.object({
  email: emailSchema,
  // The source is a hidden field; an unknown value is not the visitor's mistake, so it is dropped.
  source: z.enum(NEWSLETTER_SOURCES).nullable().catch(null),
});

export const contactMessageSchema = z.object({
  // Collapsing whitespace keeps the name on one line: it is quoted in the notification's subject.
  name: z
    .string()
    .transform((value) => value.replace(WHITESPACE_RUN, " ").trim())
    .pipe(
      z
        .string()
        .min(CONTACT_NAME_MIN_LENGTH, "Enter your name")
        .max(CONTACT_NAME_MAX_LENGTH, `Keep your name to ${CONTACT_NAME_MAX_LENGTH} characters or fewer`),
    ),
  email: emailSchema,
  topic: z.enum(CONTACT_TOPIC_VALUES, "Choose a topic"),
  // Optional: an empty field, null and undefined all mean "no order number".
  orderNumber: z
    .string()
    .trim()
    .max(ORDER_NUMBER_MAX_LENGTH, ORDER_NUMBER_MESSAGE)
    .refine((value) => value === "" || ORDER_NUMBER_PATTERN.test(value), ORDER_NUMBER_MESSAGE)
    .nullish()
    .transform((value) => (value ? value.toUpperCase() : null)),
  message: z
    .string()
    .trim()
    .min(CONTACT_MESSAGE_MIN_LENGTH, `Write at least ${CONTACT_MESSAGE_MIN_LENGTH} characters`)
    .max(CONTACT_MESSAGE_MAX_LENGTH, `Keep your message to ${CONTACT_MESSAGE_MAX_LENGTH} characters or fewer`),
});

/**
 * What the contact service accepts. Both schemas in this file give the same result when applied to
 * their own output, so the action can validate for the form and the service can validate again.
 */
export type ContactMessageInput = z.input<typeof contactMessageSchema>;

export function getContactTopicLabel(topic: ContactTopic): string {
  return CONTACT_TOPICS.find((entry) => entry.value === topic)?.label ?? topic;
}

/**
 * State of the newsletter and contact forms (`useActionState`). `code` tells the form why a
 * submit failed, for example RATE_LIMITED.
 */
export interface EngagementFormState extends FormState {
  code?: ActionErrorCode;
}
