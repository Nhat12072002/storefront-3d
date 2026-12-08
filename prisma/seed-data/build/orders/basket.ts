/**
 * What shoppers put in their basket: one to three different products, chosen by demand among the
 * products already on sale that day, the default colour more often than the others, and a second unit
 * where buyers often take two (stands for two desks, a monitor sold singly).
 */
import type { ColorKey } from "../../colors";
import type { Rng } from "../../support/random";
import { requireProduct, type CatalogProduct, type CatalogVariant } from "../catalog";

export interface BasketLine {
  product: CatalogProduct;
  variant: CatalogVariant;
  quantity: number;
}

/** A line written by hand in a recipe. Omitting the option takes the product's first option value. */
export interface RecipeLine {
  slug: string;
  colorKey: ColorKey;
  optionLabel?: string;
  quantity?: number;
}

const LINE_COUNT_WEIGHTS = [
  { count: 1, weight: 72 },
  { count: 2, weight: 22 },
  { count: 3, weight: 6 },
] as const;

/** Chance of a second unit for products whose authored data does not say otherwise. */
const DEFAULT_SECOND_UNIT_CHANCE = 0.02;
/** Share of buyers who take the first option value (the standard finish, the smaller size). */
const FIRST_OPTION_SHARE = 0.6;

/** Colours further down the list sell less: the default colour is the one on every photo. */
function colorWeight(colorIndex: number): number {
  return 1 / (colorIndex + 1);
}

function pickVariant(product: CatalogProduct, rng: Rng): CatalogVariant {
  const colorIndexes = [...new Set(product.variants.map((variant) => variant.colorIndex))];
  const colorIndex = rng.weighted(colorIndexes, colorWeight);
  const ofColor = product.variants.filter((variant) => variant.colorIndex === colorIndex);
  const [first, ...others] = ofColor;
  if (!first) throw new Error(`Product "${product.seed.slug}" has no variant in colour ${colorIndex}.`);
  return others.length === 0 || rng.chance(FIRST_OPTION_SHARE) ? first : rng.pick(others);
}

function pickQuantity(product: CatalogProduct, rng: Rng): number {
  return rng.chance(product.seed.secondUnitChance ?? DEFAULT_SECOND_UNIT_CHANCE) ? 2 : 1;
}

/** A random basket of products published by `placedAt`. */
export function pickBasket(catalog: readonly CatalogProduct[], placedAt: Date, rng: Rng): BasketLine[] {
  const available = catalog.filter((product) => product.publishedAt <= placedAt);
  const lineCount = Math.min(rng.weighted(LINE_COUNT_WEIGHTS, (entry) => entry.weight).count, available.length);
  const lines: BasketLine[] = [];
  while (lines.length < lineCount) {
    const remaining = available.filter((product) => !lines.some((line) => line.product.id === product.id));
    const product = rng.weighted(remaining, (candidate) => candidate.seed.demand);
    lines.push({ product, variant: pickVariant(product, rng), quantity: pickQuantity(product, rng) });
  }
  return lines;
}

/** Resolve a hand-written line. Throws on a colour or option the product is not sold in. */
export function resolveRecipeLine(catalog: readonly CatalogProduct[], line: RecipeLine): BasketLine {
  const product = requireProduct(catalog, line.slug);
  const variant = product.variants.find(
    (candidate) =>
      candidate.colorKey === line.colorKey &&
      (line.optionLabel === undefined ? candidate.optionIndex === 0 : candidate.optionLabel === line.optionLabel),
  );
  if (!variant) {
    throw new Error(`"${line.slug}" has no variant in ${line.colorKey}${line.optionLabel ? ` / ${line.optionLabel}` : ""}.`);
  }
  return { product, variant, quantity: line.quantity ?? 1 };
}
