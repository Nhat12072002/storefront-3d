/**
 * The email address field: one rule and one set of messages for every form that asks for an address
 * (sign in, sign up, password reset, checkout, order tracking, the newsletter and the contact form).
 * A plain module, so forms can import the limit for their native constraints.
 */
import { z } from "zod";

/** Longest address the email standards allow. */
export const EMAIL_MAX_LENGTH = 254;
export const EMAIL_REQUIRED_MESSAGE = "Enter your email address";
export const EMAIL_INVALID_MESSAGE = "Enter a valid email address";

/**
 * Trimmed and lowercased before the check: addresses are stored lowercase (see prisma/schema.prisma),
 * so "Mira@Example.com " finds its account. An empty field asks for the address; only something typed
 * that is not an address is called invalid (the pipe stops at the first failure, so never both).
 */
export const emailAddressSchema = z
  .string({ error: EMAIL_REQUIRED_MESSAGE })
  .trim()
  .toLowerCase()
  .min(1, EMAIL_REQUIRED_MESSAGE)
  .pipe(z.email(EMAIL_INVALID_MESSAGE).max(EMAIL_MAX_LENGTH, EMAIL_INVALID_MESSAGE));
