import "server-only";

import { randomBytes } from "node:crypto";

import bcrypt from "bcryptjs";

/**
 * bcrypt work factor. Each increment doubles the cost of every guess; 12 takes a few hundred milliseconds
 * per hash with bcryptjs, which is slow enough for attackers and still acceptable for a sign-in.
 * bcrypt reads at most the first 72 bytes of a password, so longer passwords are accepted but only that
 * prefix is significant. The policy in src/lib/validation/auth.ts caps passwords at 128 characters.
 */
const BCRYPT_COST = 12;

const DUMMY_SECRET_BYTE_LENGTH = 24;

/**
 * Hash of a throwaway random secret with the same work factor as real hashes. Comparing against it makes
 * "no such account" take as long as "wrong password". It is started when the module loads, so even the
 * first lookup of an unknown address after a restart costs one comparison and not an extra hash.
 */
const dummyPasswordHash: Promise<string> = bcrypt.hash(
  randomBytes(DUMMY_SECRET_BYTE_LENGTH).toString("base64url"),
  BCRYPT_COST,
);

/** Hash a password for storage. The plain value must never be logged, returned or persisted. */
export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

/**
 * Check a password against a stored hash.
 * Pass `null` when the account does not exist: a dummy comparison still runs and the result is always
 * `false`, so response time does not reveal whether an email address is registered.
 */
export async function verifyPassword(password: string, passwordHash: string | null): Promise<boolean> {
  if (passwordHash === null) {
    await bcrypt.compare(password, await dummyPasswordHash);
    return false;
  }
  return bcrypt.compare(password, passwordHash);
}
