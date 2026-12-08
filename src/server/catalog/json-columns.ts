import "server-only";

import { z } from "zod";

import { parseModelDescriptor, type ModelDescriptor } from "@/lib/three/model-descriptor";
import type { ProductFaq, ProductSpec } from "@/types/catalog";

/**
 * Parsing of the Json columns on Product. They are written by the seed and the admin form, but the
 * database does not enforce their shape, so every read validates them. Bad data must never take a
 * product page down: invalid entries are dropped and reported with the product slug.
 */
const text = z.string().trim().min(1);

const specSchema: z.ZodType<ProductSpec> = z.object({ group: text, label: text, value: text });
const faqSchema: z.ZodType<ProductFaq> = z.object({ question: text, answer: text });
const highlightSchema: z.ZodType<string> = text;

const TAG_SEPARATOR = ",";

function warn(slug: string, column: string, problem: string): void {
  console.warn(`[catalog] Product "${slug}": ${column} ${problem}`);
}

function parseList<TItem>(itemSchema: z.ZodType<TItem>, value: unknown, column: string, slug: string): TItem[] {
  if (!Array.isArray(value)) {
    warn(slug, column, "is not a list; showing none.");
    return [];
  }
  const entries: readonly unknown[] = value;
  const items = entries.flatMap((entry) => {
    const result = itemSchema.safeParse(entry);
    return result.success ? [result.data] : [];
  });
  if (items.length < entries.length) {
    warn(slug, column, `has ${entries.length - items.length} invalid entries; they were dropped.`);
  }
  return items;
}

export function parseSpecs(value: unknown, slug: string): ProductSpec[] {
  return parseList(specSchema, value, "specs", slug);
}

export function parseHighlights(value: unknown, slug: string): string[] {
  return parseList(highlightSchema, value, "highlights", slug);
}

export function parseFaqs(value: unknown, slug: string): ProductFaq[] {
  return parseList(faqSchema, value, "faqs", slug);
}

/** No descriptor is normal (the page shows the gallery only); an invalid one is reported. */
export function parseModel3d(value: unknown, slug: string): ModelDescriptor | null {
  if (value === null || value === undefined) return null;
  const descriptor = parseModelDescriptor(value);
  if (!descriptor) warn(slug, "model3d", "is not a valid descriptor; falling back to images.");
  return descriptor;
}

/** `Product.tags` is a comma-separated string. */
export function splitTags(tags: string): string[] {
  return tags
    .split(TAG_SEPARATOR)
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}
