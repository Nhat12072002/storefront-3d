import "server-only";

import { randomBytes } from "node:crypto";

import bcrypt from "bcryptjs";

/**
 * bcrypt work factor. Each increment doubles the cost of every guess; 12 takes a few hundred milliseconds
 * per hash with bcryptjs, which is slow enough for attackers and still acceptable for a sign-in.
 * bcrypt reads at most the first 72 bytes of a password, so longer passwords are accepted but only that
 * prefix is significant. The policy in src/lib/validation/account.ts caps passwords at 128 characters.
 */
const BCRYPT_COST = 12;

const DUMMY_SECRET_BYTE_LENGTH = 24;

/**
 * Generated passwords are read aloud or copied by hand once, so the alphabet leaves out what is easy to
 * confuse (0/O, 1/I) and has exactly 32 symbols: `byte & 31` then picks each one with equal odds, since
 * 32 divides 256. Four groups of five give 20 symbols, 100 bits, far beyond guessing within the sign-in
 * limits, and 23 characters with the dashes, inside the 10 to 128 of the password policy.
 */
const GENERATED_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const GENERATED_SYMBOL_MASK = GENERATED_ALPHABET.length - 1;
const GENERATED_GROUP_COUNT = 4;
const GENERATED_GROUP_LENGTH = 5;
const GENERATED_GROUP_SEPARATOR = "-";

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

/**
 * A random password for an account staff create or reset, shaped `XXXXX-XXXXX-XXXXX-XXXXX`. It is shown
 * once to the person who asked for it and must never be logged, stored or put in an audit record.
 */
export function generatePassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(GENERATED_GROUP_COUNT * GENERATED_GROUP_LENGTH));
  const symbols = Array.from(bytes, (byte) => GENERATED_ALPHABET[byte & GENERATED_SYMBOL_MASK]);
  const groups = Array.from({ length: GENERATED_GROUP_COUNT }, (_, index) =>
    symbols.slice(index * GENERATED_GROUP_LENGTH, (index + 1) * GENERATED_GROUP_LENGTH).join(""),
  );
  return groups.join(GENERATED_GROUP_SEPARATOR);
}
