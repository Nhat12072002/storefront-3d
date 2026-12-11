import { describe, expect, it } from "vitest";

import { generatePassword } from "@/lib/auth/password";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/validation/account";

/**
 * The show-once password staff hand over (spec 5.5): four dash-separated groups of five symbols from an
 * alphabet without look-alikes, long enough for the password policy, and never the same twice.
 */

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const SHAPE = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}(?:-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}){3}$/;
const SAMPLE_SIZE = 1_000;

describe("generatePassword", () => {
  const sample = Array.from({ length: SAMPLE_SIZE }, () => generatePassword());

  it("draws from 32 symbols, none of them easy to confuse", () => {
    expect(new Set(ALPHABET).size).toBe(32);
    for (const confusable of ["0", "O", "1", "I"]) expect(ALPHABET).not.toContain(confusable);
  });

  it("is four groups of five symbols", () => {
    for (const password of sample) {
      expect(password).toMatch(SHAPE);
      expect(password).toHaveLength(23);
      expect(password.replaceAll("-", "")).toHaveLength(20);
    }
  });

  it("fits the password policy an admin's chosen password must meet", () => {
    for (const password of sample) {
      expect(password.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
      expect(password.length).toBeLessThanOrEqual(PASSWORD_MAX_LENGTH);
    }
  });

  it("never repeats across a thousand draws", () => {
    expect(new Set(sample).size).toBe(SAMPLE_SIZE);
  });

  it("uses every symbol of the alphabet", () => {
    // 20,000 draws over 32 symbols: a symbol the mask can never reach would be missing here.
    const seen = new Set(sample.join("").replaceAll("-", ""));
    expect([...seen].sort().join("")).toBe([...ALPHABET].sort().join(""));
  });
});
