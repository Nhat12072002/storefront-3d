import "server-only";

import type { EmailMessage } from "./message";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const RESEND_TIMEOUT_MS = 10_000;
const MAX_ERROR_DETAIL_LENGTH = 300;

/** The reason Resend gave for a rejection. Never includes the message that was being sent. */
async function readErrorDetail(response: Response): Promise<string> {
  const body = (await response.text()).trim();
  if (!body) return "no details in the response";
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === "object" && "message" in parsed && typeof parsed.message === "string") {
      return parsed.message.slice(0, MAX_ERROR_DETAIL_LENGTH);
    }
  } catch {
    // Not JSON (for example a gateway error page): fall through to the raw text below.
  }
  return body.slice(0, MAX_ERROR_DETAIL_LENGTH);
}

/**
 * Deliver through the Resend HTTP API (https://resend.com/docs/api-reference/emails/send-email) with plain
 * `fetch`. Configuration is read on every call so a changed environment needs no rebuild.
 */
export async function sendWithResend(message: EmailMessage): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    throw new Error('EMAIL_PROVIDER is "resend" but RESEND_API_KEY or EMAIL_FROM is not set.');
  }

  let response: Response;
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error("The Resend API could not be reached.", { cause: error });
  }

  if (!response.ok) {
    throw new Error(`Resend rejected the email (HTTP ${response.status}): ${await readErrorDetail(response)}`);
  }
}
