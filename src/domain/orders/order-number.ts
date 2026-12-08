/**
 * Human-facing order numbers such as "SOT-7K4P2Q". Pure functions: randomness is passed in.
 */
import { STORE } from "@/config/store";

/** 32 symbols that cannot be confused when read aloud or typed: no 0/O, no 1/I. */
export const ORDER_NUMBER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const ORDER_NUMBER_CODE_LENGTH = 6;

const ORDER_NUMBER_SEPARATOR = "-";
const ORDER_NUMBER_PATTERN = new RegExp(
  `^${STORE.orderNumberPrefix}${ORDER_NUMBER_SEPARATOR}[${ORDER_NUMBER_ALPHABET}]{${ORDER_NUMBER_CODE_LENGTH}}$`,
);

/**
 * Source of uniform random integers in [0, exclusiveMax).
 * Production passes `randomInt` from node:crypto; tests pass a deterministic sequence.
 */
export type RandomIndex = (exclusiveMax: number) => number;

/** Build an order number from `ORDER_NUMBER_CODE_LENGTH` random symbols. Uniqueness is the caller's job. */
export function generateOrderNumber(randomIndex: RandomIndex): string {
  let code = "";
  for (let position = 0; position < ORDER_NUMBER_CODE_LENGTH; position += 1) {
    const index = randomIndex(ORDER_NUMBER_ALPHABET.length);
    const symbol = ORDER_NUMBER_ALPHABET[index];
    if (symbol === undefined) {
      throw new RangeError(`Random index ${index} is outside [0, ${ORDER_NUMBER_ALPHABET.length}).`);
    }
    code += symbol;
  }
  return `${STORE.orderNumberPrefix}${ORDER_NUMBER_SEPARATOR}${code}`;
}

/** Trim and uppercase what a person typed, so "sot-7k4p2q " finds its order. */
export function normalizeOrderNumber(input: string): string {
  return input.trim().toUpperCase();
}

/** True for a well-formed order number. Run `normalizeOrderNumber` on typed input first. */
export function isOrderNumber(value: string): boolean {
  return ORDER_NUMBER_PATTERN.test(value);
}
