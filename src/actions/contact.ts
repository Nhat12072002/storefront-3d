"use server";

import { toFieldErrors } from "@/lib/validation/address";
import { contactMessageSchema, type EngagementFormState } from "@/lib/validation/engagement";
import { CHECK_FIELDS_MESSAGE } from "@/lib/validation/messages";
import {
  CONTACT_CONFIRMATION,
  CONTACT_RATE_LIMIT,
  getRateLimitMessage,
  guardPublicForm,
  submitContactMessage,
} from "@/server/engagement";

function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Contact form for `useActionState`. Form fields: `name`, `email`, `topic` (see CONTACT_TOPICS),
 * an optional `orderNumber`, `message` and the honeypot input named by HONEYPOT_FIELD.
 */
export async function submitContactMessageAction(
  _previousState: EngagementFormState,
  formData: FormData,
): Promise<EngagementFormState> {
  const values = {
    name: readText(formData, "name"),
    email: readText(formData, "email"),
    topic: readText(formData, "topic"),
    orderNumber: readText(formData, "orderNumber"),
    message: readText(formData, "message"),
  };

  const guard = await guardPublicForm(formData, CONTACT_RATE_LIMIT);
  // A bot gets the usual confirmation, so it learns nothing, and nothing is stored or emailed.
  if (guard.outcome === "bot") return { status: "success", message: CONTACT_CONFIRMATION };
  if (guard.outcome === "rate_limited") {
    return { status: "error", code: "RATE_LIMITED", message: getRateLimitMessage(guard.retryAfterMs), values };
  }

  const parsed = contactMessageSchema.safeParse(values);
  if (!parsed.success) {
    return {
      status: "error",
      code: "VALIDATION",
      message: CHECK_FIELDS_MESSAGE,
      fieldErrors: toFieldErrors(parsed.error),
      values,
    };
  }

  const result = await submitContactMessage(parsed.data);
  if (!result.ok) {
    const { code, message, fieldErrors } = result.error;
    return { status: "error", code, message, fieldErrors, values };
  }
  return { status: "success", message: result.message };
}
