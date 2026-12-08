"use server";

import { toFieldErrors } from "@/lib/validation/address";
import { newsletterSchema, type EngagementFormState } from "@/lib/validation/engagement";
import {
  NEWSLETTER_CONFIRMATION,
  NEWSLETTER_RATE_LIMIT,
  getRateLimitMessage,
  guardPublicForm,
  subscribeToNewsletter,
} from "@/server/engagement";

function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Newsletter sign-up for `useActionState`. Form fields: `email`, a hidden `source`
 * (see NEWSLETTER_SOURCES) and the honeypot input named by HONEYPOT_FIELD.
 */
export async function subscribeToNewsletterAction(
  _previousState: EngagementFormState,
  formData: FormData,
): Promise<EngagementFormState> {
  const values = { email: readText(formData, "email") };

  const guard = await guardPublicForm(formData, NEWSLETTER_RATE_LIMIT);
  // A bot gets the usual confirmation, so it learns nothing, and nothing is stored.
  if (guard.outcome === "bot") return { status: "success", message: NEWSLETTER_CONFIRMATION };
  if (guard.outcome === "rate_limited") {
    return { status: "error", code: "RATE_LIMITED", message: getRateLimitMessage(guard.retryAfterMs), values };
  }

  const parsed = newsletterSchema.safeParse({ email: values.email, source: readText(formData, "source") });
  if (!parsed.success) {
    return {
      status: "error",
      code: "VALIDATION",
      message: "Enter a valid email address.",
      fieldErrors: toFieldErrors(parsed.error),
      values,
    };
  }

  const result = await subscribeToNewsletter(parsed.data.email, parsed.data.source);
  if (!result.ok) {
    const { code, message, fieldErrors } = result.error;
    return { status: "error", code, message, fieldErrors, values };
  }
  return { status: "success", message: result.message };
}
