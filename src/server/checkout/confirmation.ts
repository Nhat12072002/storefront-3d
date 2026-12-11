import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";

import { COOKIE_MAX_AGE, baseCookieOptions } from "@/lib/cookies";

/**
 * Proof that this browser placed an order, so the confirmation page can show a guest's order without
 * an account: an httpOnly cookie holding the order number and an HMAC of it. Order numbers are short
 * and guessable; the signature is what makes the cookie impossible to forge for someone else's order.
 */
export const ORDER_CONFIRMATION_COOKIE = "sotto_order_confirmation";

const MIN_SECRET_LENGTH = 32;
const SIGNATURE_PURPOSE = "order-confirmation";
const VALUE_SEPARATOR = ".";

let fallbackSecret: string | null = null;

/**
 * AUTH_SECRET signs the cookie. Without it (local development) a random per-process secret is used:
 * confirmations then stop verifying after a restart, which only hides the confirmation page.
 */
function signingSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= MIN_SECRET_LENGTH) return configured;
  if (!fallbackSecret) {
    fallbackSecret = randomBytes(MIN_SECRET_LENGTH).toString("base64url");
    console.warn(
      "[checkout] AUTH_SECRET is missing or shorter than 32 characters; order confirmations use a temporary secret.",
    );
  }
  return fallbackSecret;
}

function sign(orderNumber: string): string {
  return createHmac("sha256", signingSecret()).update(`${SIGNATURE_PURPOSE}:${orderNumber}`).digest("base64url");
}

/** Remember the order this browser just placed. Server Actions only (it sets a cookie). */
export async function rememberPlacedOrder(orderNumber: string): Promise<void> {
  const cookieStore = await cookies();
  const value = `${orderNumber}${VALUE_SEPARATOR}${sign(orderNumber)}`;
  cookieStore.set(ORDER_CONFIRMATION_COOKIE, value, baseCookieOptions(COOKIE_MAX_AGE.orderConfirmation));
}

/** Forget the order this browser placed (an expired cookie with the same attributes). Server Actions only. */
export async function forgetPlacedOrder(): Promise<void> {
  (await cookies()).set(ORDER_CONFIRMATION_COOKIE, "", { ...baseCookieOptions(0), expires: new Date(0) });
}

/** True when this browser placed `orderNumber` (a valid, unexpired confirmation cookie names it). */
export async function isRememberedOrder(orderNumber: string): Promise<boolean> {
  const value = (await cookies()).get(ORDER_CONFIRMATION_COOKIE)?.value;
  if (!value) return false;
  const separatorIndex = value.lastIndexOf(VALUE_SEPARATOR);
  if (separatorIndex <= 0 || value.slice(0, separatorIndex) !== orderNumber) return false;
  const given = Buffer.from(value.slice(separatorIndex + 1));
  const expected = Buffer.from(sign(orderNumber));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
