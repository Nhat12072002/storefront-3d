/**
 * Shape of an authored product. One entry describes a product the way a merchandiser thinks about
 * it; prisma/seed-data/build/catalog.ts expands it into Product, ProductVariant, Inventory and
 * ProductImage rows.
 */
import type { FamilyParams, ProceduralFamily, SurfaceFinish } from "@/lib/three/model-descriptor";

import type { BrandSlug } from "../brands";
import type { CategorySlug } from "../categories";
import type { ColorKey } from "../colors";

export type SeedSpec = { group: string; label: string; value: string };

export type SeedFaq = { question: string; answer: string };

/**
 * Material palette of one colour the product is sold in. The body colour is not authored: it is always
 * the swatch of `key`, so the swatch a shopper clicks and the object they see cannot disagree.
 */
export type SeedColorway = {
  key: ColorKey;
  /** Finish of the main shell: cups, cabinet, plinth, chassis. */
  bodyFinish: SurfaceFinish;
  /** Colour and finish of structural parts: yokes, trim rings, knobs, feet, tonearm. */
  accent: readonly [hex: string, finish: SurfaceFinish];
  /** Colour and finish of soft parts: cushions, headband pad, grille cloth, straps. */
  soft: readonly [hex: string, finish: "leather" | "fabric"];
  /** Small highlight: indicator light, logo inlay, stitching. */
  detail?: string;
};

export type SeedOptionValue = {
  label: string;
  /** Option segment of the SKU. */
  skuCode: string;
  /** Price in cents when this option costs something other than the product's base price. */
  priceCents?: number;
};

/** A second choice next to colour. `finish` and `size` map to the ProductVariant columns of the same name. */
export type SeedOption = {
  kind: "finish" | "size";
  values: readonly SeedOptionValue[];
};

/** Procedural 3D family with the params the catalog plan fixes; omitted params take the schema default. */
export type SeedModel = {
  [Family in ProceduralFamily]: { family: Family; params: Partial<FamilyParams[Family]> };
}[ProceduralFamily];

/** Stock that departs from the healthy default (see the stock scenarios in docs/CATALOG-PLAN.md). */
export type SeedStockException = {
  colorKey: ColorKey;
  /** Limits the exception to one option value; omitted means every option of the colour. */
  optionLabel?: string;
  quantity: number;
  allowBackorder?: boolean;
};

export type SeedProduct = {
  slug: string;
  name: string;
  brand: BrandSlug;
  category: CategorySlug;
  /** Product segment of the SKU. */
  skuCode: string;
  tagline: string;
  /** Paragraphs, stored joined by a blank line. */
  description: readonly string[];
  /** Base price in cents. */
  priceCents: number;
  /** Original price in cents for a product on sale. */
  compareAtCents?: number;
  badge?: string;
  isFeatured?: boolean;
  /** Days between publication and the moment of seeding. */
  publishedDaysAgo: number;
  /** Relative weight in the order generator: how often shoppers buy this product. */
  demand: number;
  /** Chance that a buyer takes two units in one order (stands, monitors sold singly, stereo pairs). */
  secondUnitChance?: number;
  materials: string;
  dimensions: string;
  weightGrams: number;
  specs: readonly SeedSpec[];
  highlights: readonly string[];
  faqs: readonly SeedFaq[];
  tags: readonly string[];
  seoTitle: string;
  seoDescription: string;
  /** Colours in display order; the first one is the default variant. */
  colorways: readonly SeedColorway[];
  option?: SeedOption;
  model: SeedModel;
  stockExceptions?: readonly SeedStockException[];
};
