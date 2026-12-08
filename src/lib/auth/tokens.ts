import "server-only";

import { createHash, randomBytes } from "node:crypto";

/** 32 random bytes carry 256 bits of entropy, far beyond what an attacker can guess online. */
const TOKEN_BYTE_LENGTH = 32;

/** 32 bytes always encode to exactly 43 unpadded base64url characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Opaque secret for a session cookie or a password reset link. Only its hash is ever stored. */
export function generateToken(): string {
  return randomBytes(TOKEN_BYTE_LENGTH).toString("base64url");
}

/**
 * SHA-256 of a token, hex encoded, used as the database lookup key.
 * A fast hash is enough here (unlike for passwords) because the input is 256 random bits, and it means a
 * leaked database cannot be replayed as cookies or reset links.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Cheap shape check that rejects junk before it is hashed and sent to the database. */
export function isWellFormedToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}
