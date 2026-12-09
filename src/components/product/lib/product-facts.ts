import { STORE } from "@/config/store";
import type { ProductSpec } from "@/types/catalog";

const PARAGRAPH_BREAK = /\n\s*\n/;
const GRAMS_PER_KILOGRAM = 1000;
/** Weights from this many grams up read better in kilograms ("9.6 kg", not "9600 g"). */
const KILOGRAM_DISPLAY_FROM_GRAMS = 1000;

/** The catalog stores the description as paragraphs separated by a blank line. */
export function descriptionParagraphs(description: string): string[] {
  return description
    .split(PARAGRAPH_BREAK)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

export interface WeightFigure {
  value: number;
  decimals: number;
  unit: "g" | "kg";
}

/** 318 g stays in grams; 9600 g becomes 9.6 kg. */
export function weightFigure(grams: number): WeightFigure {
  if (grams < KILOGRAM_DISPLAY_FROM_GRAMS) return { value: grams, decimals: 0, unit: "g" };
  const kilograms = grams / GRAMS_PER_KILOGRAM;
  return { value: kilograms, decimals: Number.isInteger(kilograms) ? 0 : 1, unit: "kg" };
}

export function formatWeight(grams: number): string {
  const { value, decimals, unit } = weightFigure(grams);
  const formatter = new Intl.NumberFormat(STORE.locale, { maximumFractionDigits: decimals });
  return `${formatter.format(value)} ${unit}`;
}

/** The first "a × b × c unit" triple of a catalog dimension text, with its unit. */
export interface DimensionTriple {
  values: [number, number, number];
  unit: string;
}

const TRIPLE = /(\d+(?:[.,]\d+)?)\s*[×xX]\s*(\d+(?:[.,]\d+)?)\s*[×xX]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/;

/**
 * Reads "190 × 165 × 82 mm" (or the first triple of a longer text). The catalog lists the three
 * measures in a different axis order per product family, so callers show them as an overall size,
 * never as a labelled height or width.
 */
export function parseDimensionTriple(text: string): DimensionTriple | null {
  const match = TRIPLE.exec(text);
  if (!match) return null;
  const [, first, second, third, unit] = match;
  const values = [first, second, third].map((value) => Number.parseFloat(value.replace(",", ".")));
  if (values.some((value) => !Number.isFinite(value) || value <= 0)) return null;
  return { values: [values[0], values[1], values[2]], unit };
}

/** "Anodised aluminium cups and yokes, stainless steel headband core, …" as separate parts. */
export function materialParts(materials: string): string[] {
  return materials
    .split(/[;,]\s*/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
}

export interface SpecGroup {
  name: string;
  items: Array<{ label: string; value: string }>;
}

/** Specs grouped in the order their groups first appear in the catalog. */
export function groupSpecs(specs: readonly ProductSpec[]): SpecGroup[] {
  const groups = new Map<string, SpecGroup>();
  for (const spec of specs) {
    const group = groups.get(spec.group) ?? { name: spec.group, items: [] };
    group.items.push({ label: spec.label, value: spec.value });
    groups.set(spec.group, group);
  }
  return [...groups.values()];
}
