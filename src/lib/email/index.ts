import "server-only";

/**
 * Email layer. Every message the app sends goes through `sendEmail`; bodies are built with `renderEmail`.
 *
 * The provider is chosen by EMAIL_PROVIDER, read on every call:
 * - "console" (default): prints the message to the server log. Nothing is delivered. In production the body
 *   is withheld, because bodies carry single-use links.
 * - "resend": delivers through the Resend HTTP API using RESEND_API_KEY and EMAIL_FROM.
 *
 * `sendEmail` rejects when the provider fails. Callers decide whether that failure may reach the visitor:
 * flows that must not reveal whether an account exists (password reset) log it instead.
 */
import { logEmailToConsole } from "./console-provider";
import type { EmailMessage } from "./message";
import { sendWithResend } from "./resend-provider";

export { renderEmail } from "./render";

const DEFAULT_PROVIDER = "console";
const LINE_BREAK_PATTERN = /[\r\n]/;

/** A line break in the recipient or subject is never legitimate and is the classic header-injection vector. */
function assertSingleLine(field: "to" | "subject", value: string): void {
  if (value.trim().length === 0 || LINE_BREAK_PATTERN.test(value)) {
    throw new Error(`Cannot send email: "${field}" must be a non-empty single line.`);
  }
}

/** Send one message: `{ to, subject, text, html? }`. Rejects with a descriptive error when the provider fails. */
export async function sendEmail(message: EmailMessage): Promise<void> {
  assertSingleLine("to", message.to);
  assertSingleLine("subject", message.subject);

  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase() || DEFAULT_PROVIDER;
  switch (provider) {
    case "console":
      logEmailToConsole(message);
      return;
    case "resend":
      await sendWithResend(message);
      return;
    default:
      throw new Error(`Unknown EMAIL_PROVIDER "${provider}". Use "console" or "resend".`);
  }
}
