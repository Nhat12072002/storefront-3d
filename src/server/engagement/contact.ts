import "server-only";

import { io } from "next/cache";
import type { z } from "zod";

import { STORE } from "@/config/store";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { toFieldErrors } from "@/lib/validation/address";
import { contactMessageSchema, getContactTopicLabel, type ContactMessageInput } from "@/lib/validation/engagement";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import { fail, ok, type ActionResult } from "@/types/action";

type ContactMessage = z.output<typeof contactMessageSchema>;

/**
 * Promises no reply: this is a demo store, and the note beside the contact form says no reply is sent.
 * True for every sender, since a bot gets the same confirmation (see the action).
 */
export const CONTACT_CONFIRMATION = "Your message is in the studio’s inbox. This is a demo store, so no reply is sent.";

function buildNotificationText(message: ContactMessage, reference: string): string {
  return [
    `New message from the ${STORE.name} contact form.`,
    "",
    `Name: ${message.name}`,
    `Email: ${message.email}`,
    `Topic: ${getContactTopicLabel(message.topic)}`,
    `Order number: ${message.orderNumber ?? "not given"}`,
    `Reference: ${reference}`,
    "",
    message.message,
  ].join("\n");
}

/**
 * Store a contact message, then tell the store about it by email.
 * The message is saved first and the notification is best effort: if the email provider fails the
 * visitor still gets a confirmation, because the message is safe in the database and shows up in
 * the admin inbox.
 */
export async function submitContactMessage(input: ContactMessageInput): Promise<ActionResult<{ id: string }>> {
  const parsed = contactMessageSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION", CHECK_FIELDS_MESSAGE, toFieldErrors(parsed.error));
  }
  const message = parsed.data;

  // A write path: keep it out of any prerender, like every uncached read (docs/CONVENTIONS.md section 4).
  await io();
  const stored = await db.contactMessage.create({
    data: {
      name: message.name,
      email: message.email,
      topic: message.topic,
      orderNumber: message.orderNumber,
      message: message.message,
    },
    select: { id: true },
  });

  try {
    await sendEmail({
      to: STORE.supportEmail,
      subject: `Contact form: ${getContactTopicLabel(message.topic)} (${message.name})`,
      text: buildNotificationText(message, stored.id),
    });
  } catch (error) {
    // Deliberately not rethrown: see the function comment. The log carries what support needs to follow up.
    console.error("[engagement] Contact message stored, but the store notification failed.", {
      contactMessageId: stored.id,
      error,
    });
  }

  return ok({ id: stored.id }, CONTACT_CONFIRMATION);
}
