/**
 * Password hashes for seeded accounts.
 *
 * The app hashes with bcrypt in src/lib/auth/password.ts, which the seed cannot import (it is marked
 * "server-only"), so the cost factor is repeated here and an integration test signs in against the
 * seeded hashes with the app's own verifyPassword.
 *
 * Two departures from the app, both so that two seed runs write identical rows:
 * - Accounts people sign in with get a salt derived from their email address instead of a random one.
 *   A salt only has to be unique per account, which this still is; it is not a secret.
 * - Generated customers get a locked hash: bcrypt-shaped, so the sign-in code handles it normally, but
 *   not the hash of any password, so nobody can sign in as them. Hashing a real password for each of
 *   them would also cost about a quarter of a second per customer.
 */
import { createHash } from "node:crypto";

import bcrypt from "bcryptjs";

/** Same work factor as BCRYPT_COST in src/lib/auth/password.ts. */
export const SEED_BCRYPT_COST = 12;

const BCRYPT_VERSION = "2b";
const BCRYPT_ALPHABET = "./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const SALT_LENGTH = 22;
const CHECKSUM_LENGTH = 31;

/** `length` characters of the bcrypt alphabet derived from a label. */
function bcryptCharacters(label: string, length: number): string {
  const digest = createHash("sha512").update(label).digest();
  let characters = "";
  for (let index = 0; index < length; index += 1) {
    characters += BCRYPT_ALPHABET[digest[index] % BCRYPT_ALPHABET.length];
  }
  return characters;
}

function bcryptPrefix(): string {
  return `$${BCRYPT_VERSION}$${SEED_BCRYPT_COST}$`;
}

/** bcrypt hash of `password` with a salt derived from the account's email address. */
export function hashSeedPassword(password: string, email: string): Promise<string> {
  const salt = `${bcryptPrefix()}${bcryptCharacters(`seed-salt:${email}`, SALT_LENGTH)}`;
  return bcrypt.hash(password, salt);
}

/** A well-formed bcrypt hash that no password matches: the account exists but cannot be signed in to. */
export function lockedPasswordHash(email: string): string {
  const body = bcryptCharacters(`seed-locked:${email}`, SALT_LENGTH + CHECKSUM_LENGTH);
  return `${bcryptPrefix()}${body}`;
}
