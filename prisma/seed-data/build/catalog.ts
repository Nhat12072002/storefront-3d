/**
 * The catalog index: every authored product with its ids and expanded variants. The row builders for
 * products, variants, inventory and images, and the order generator, all read this one structure, so a
 * SKU, a price or an id is worked out in exactly one place.
 */
import { getEffectivePrice } from "@/domain/catalog/pricing";
import type { Prisma } from "@/generated/prisma/client";
import type { Money } from "@/lib/money";

import { BRANDS } from "../brands";
import { CATEGORIES } from "../categories";
import { COLORS, type ColorKey } from "../colors";
import type { SeedOption, SeedOptionValue, SeedProduct } from "../products/types";
import { daysBefore } from "../support/clock";
import { seedId } from "../support/ids";

/** Separator between the parts of a SKU ("SOT-ONE-GRA-LTH") and of a variant name ("Graphite · Leather pads"). */
const SKU_SEPARATOR = "-";
const VARIANT_NAME_SEPARATOR = " · ";

export interface CatalogVariant {
  id: string;
  sku: string;
  name: string;
  colorKey: ColorKey;
  colorName: string;
  colorHex: string;
  /** The option value of this variant (finish or size), or null for a product with colours only. */
  optionLabel: string | null;
  finish: string | null;
  size: string | null;
  /** Stored override in cents; null when the variant costs the product's base price. */
  priceOverride: Money | null;
  /** What a shopper pays for one unit. */
  unitPrice: Money;
  /** Position of the colour in the product's colourways (0 = the default colour). */
  colorIndex: number;
  /** Position of the option value (0 = the first value, or the only variant of a colour). */
  optionIndex: number;
  position: number;
  isDefault: boolean;
}

export interface CatalogProduct {
  id: string;
  seed: SeedProduct;
  brandName: string;
  categoryName: string;
  publishedAt: Date;
  variants: readonly CatalogVariant[];
}

function findBrand(product: SeedProduct): (typeof BRANDS)[number] {
  const brand = BRANDS.find((candidate) => candidate.slug === product.brand);
  if (!brand) throw new Error(`Product "${product.slug}" names an unknown brand "${product.brand}".`);
  return brand;
}

function findCategoryName(product: SeedProduct): string {
  const category = CATEGORIES.find((candidate) => candidate.slug === product.category);
  if (!category) throw new Error(`Product "${product.slug}" names an unknown category "${product.category}".`);
  return category.name;
}

function priceOverrideOf(product: SeedProduct, value: SeedOptionValue | null): Money | null {
  const price = value?.priceCents;
  return price === undefined || price === product.priceCents ? null : price;
}

function optionColumns(option: SeedOption | undefined, value: SeedOptionValue | null) {
  return {
    finish: option?.kind === "finish" && value ? value.label : null,
    size: option?.kind === "size" && value ? value.label : null,
  };
}

function expandVariants(product: SeedProduct, brandSkuCode: string): CatalogVariant[] {
  const optionValues: ReadonlyArray<SeedOptionValue | null> = product.option?.values ?? [null];
  return product.colorways.flatMap((colorway, colorIndex) =>
    optionValues.map((value, optionIndex) => {
      const color = COLORS[colorway.key];
      const sku = [brandSkuCode, product.skuCode, color.skuCode, value?.skuCode]
        .filter((part): part is string => part !== undefined)
        .join(SKU_SEPARATOR);
      const priceOverride = priceOverrideOf(product, value);
      const position = colorIndex * optionValues.length + optionIndex;
      return {
        id: seedId("variant", sku),
        sku,
        name: value ? `${color.name}${VARIANT_NAME_SEPARATOR}${value.label}` : color.name,
        colorKey: colorway.key,
        colorName: color.name,
        colorHex: color.hex,
        optionLabel: value?.label ?? null,
        ...optionColumns(product.option, value),
        priceOverride,
        unitPrice: getEffectivePrice(
          { price: priceOverride, compareAtPrice: null },
          { basePrice: product.priceCents, compareAtPrice: product.compareAtCents ?? null },
        ).price,
        colorIndex,
        optionIndex,
        position,
        isDefault: position === 0,
      };
    }),
  );
}

/** Index every product. Throws on a duplicate slug or SKU, which would break the unique indexes anyway. */
export function buildCatalog(products: readonly SeedProduct[], now: Date): CatalogProduct[] {
  const catalog = products.map((product) => {
    const brand = findBrand(product);
    return {
      id: seedId("product", product.slug),
      seed: product,
      brandName: brand.name,
      categoryName: findCategoryName(product),
      publishedAt: daysBefore(now, product.publishedDaysAgo),
      variants: expandVariants(product, brand.skuCode),
    };
  });
  assertUnique(catalog.map((product) => product.seed.slug), "product slug");
  assertUnique(catalog.flatMap((product) => product.variants.map((variant) => variant.sku)), "SKU");
  return catalog;
}

function assertUnique(values: readonly string[], label: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) throw new Error(`Duplicate ${label} "${value}" in the authored catalog.`);
    seen.add(value);
  }
}

export function buildVariantRows(catalog: readonly CatalogProduct[]): Prisma.ProductVariantCreateManyInput[] {
  return catalog.flatMap((product) =>
    product.variants.map((variant) => ({
      id: variant.id,
      productId: product.id,
      sku: variant.sku,
      name: variant.name,
      colorName: variant.colorName,
      colorKey: variant.colorKey,
      colorHex: variant.colorHex,
      finish: variant.finish,
      size: variant.size,
      price: variant.priceOverride,
      compareAtPrice: null,
      position: variant.position,
      isDefault: variant.isDefault,
      createdAt: product.publishedAt,
      updatedAt: product.publishedAt,
    })),
  );
}

/** Find a product by slug; throws for a slug that is not authored (a typo in a recipe). */
export function requireProduct(catalog: readonly CatalogProduct[], slug: string): CatalogProduct {
  const product = catalog.find((candidate) => candidate.seed.slug === slug);
  if (!product) throw new Error(`No authored product has the slug "${slug}".`);
  return product;
}
