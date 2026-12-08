import type { ModelDimensions } from "./types";

/**
 * Reads a catalog dimension text ("190 × 165 × 82 mm", "Case 58 × 48 × 24 mm",
 * "170 × 172 × 75 mm open, 150 × 130 × 75 mm folded", "32 × 18 × 24 cm") into metres.
 * The first triple wins. Returns null when the text has no triple.
 */
const TRIPLE = /(\d+(?:[.,]\d+)?)\s*[×xX]\s*(\d+(?:[.,]\d+)?)\s*[×xX]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/;

const UNIT_TO_METRES: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1 };

export function parseDimensions(text: string | null | undefined): ModelDimensions | null {
  if (!text) return null;
  const match = TRIPLE.exec(text);
  if (!match) return null;
  const [, first, second, third, unit] = match;
  const factor = UNIT_TO_METRES[unit] ?? UNIT_TO_METRES.mm;
  const values = [first, second, third].map((value) => Number.parseFloat(value.replace(",", ".")) * factor);
  if (values.some((value) => !Number.isFinite(value) || value <= 0)) return null;
  return [values[0], values[1], values[2]];
}

/** Clamps a parsed size to a plausible range around the family default (guards against typos). */
export function plausibleDimensions(
  parsed: ModelDimensions | null | undefined,
  fallback: ModelDimensions,
  tolerance = 2.5,
): ModelDimensions {
  if (!parsed) return fallback;
  const clampOne = (value: number, reference: number) => Math.min(Math.max(value, reference / tolerance), reference * tolerance);
  return [clampOne(parsed[0], fallback[0]), clampOne(parsed[1], fallback[1]), clampOne(parsed[2], fallback[2])];
}
