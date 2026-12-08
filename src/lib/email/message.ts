/** One outgoing email as accepted by `sendEmail` and by every provider. */
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}
