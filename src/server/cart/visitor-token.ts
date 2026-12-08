import "server-only";

import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";

import { COOKIE_MAX_AGE, COOKIE_NAMES, baseCookieOptions } from "@/lib/cookies";

/**
 * Opaque tokens that identify a cart or a wishlist (Cart.token, Wishlist.token) and the httpOnly
 * cookies that carry them. A token is the only proof of ownership a guest has, so it is long and random.
 */
const VISITOR_TOKEN_BYTES = 32;
/** 32 bytes always encode to exactly 43 unpadded base64url characters. */
const VISITOR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type VisitorCookie = "cart" | "wishlist";

export function createVisitorToken(): string {
  return randomBytes(VISITOR_TOKEN_BYTES).toString("base64url");
}

/** Cheap shape check that keeps junk cookie values away from the database. */
export function isVisitorToken(value: unknown): value is string {
  return typeof value === "string" && VISITOR_TOKEN_PATTERN.test(value);
}

/** The token in this browser's cart or wishlist cookie, or null. Safe during render. */
export async function readVisitorToken(kind: VisitorCookie): Promise<string | null> {
  const value = (await cookies()).get(COOKIE_NAMES[kind])?.value;
  return isVisitorToken(value) ? value : null;
}

/** Point the cookie at `token`. Server Actions and Route Handlers only (Next.js throws elsewhere). */
export async function writeVisitorToken(kind: VisitorCookie, token: string): Promise<void> {
  const cookieStore = await cookies();
  if (cookieStore.get(COOKIE_NAMES[kind])?.value === token) return;
  cookieStore.set(COOKIE_NAMES[kind], token, baseCookieOptions(COOKIE_MAX_AGE[kind]));
}

/** Remove the cookie (an expired cookie with the same attributes). Server Actions and Route Handlers only. */
export async function clearVisitorToken(kind: VisitorCookie): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAMES[kind], "", { ...baseCookieOptions(0), expires: new Date(0) });
}
