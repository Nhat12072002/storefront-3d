import "server-only";

import type { EmailMessage } from "./message";

const FRAME_WIDTH = 72;
const FRAME_LINE = "=".repeat(FRAME_WIDTH);
const DIVIDER_LINE = "-".repeat(FRAME_WIDTH);

/** "listener@sotto.example" becomes "l***@sotto.example": enough to trace a message without logging the address. */
function maskAddress(address: string): string {
  const separatorIndex = address.lastIndexOf("@");
  if (separatorIndex < 1) return "***";
  return `${address.slice(0, 1)}***${address.slice(separatorIndex)}`;
}

/**
 * Development provider: prints the message to the server log instead of delivering it, so flows that depend
 * on an emailed link (password reset) work locally by copying the link from the terminal.
 *
 * Message bodies carry single-use tokens. In production the body and the full address are therefore never
 * written to the log; only a warning that nothing was delivered is.
 */
export function logEmailToConsole(message: EmailMessage): void {
  if (process.env.NODE_ENV === "production") {
    console.warn(
      `[email] EMAIL_PROVIDER is "console", so nothing was delivered (to ${maskAddress(message.to)}, ` +
        `subject "${message.subject}"). The body is withheld from production logs. Configure "resend" to send mail.`,
    );
    return;
  }

  console.info(
    [
      "",
      FRAME_LINE,
      "EMAIL (console provider: printed here, not delivered)",
      `To:      ${message.to}`,
      `Subject: ${message.subject}`,
      DIVIDER_LINE,
      message.text.trimEnd(),
      FRAME_LINE,
      "",
    ].join("\n"),
  );
}
