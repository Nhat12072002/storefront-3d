import "server-only";

import { getEffectivePrice } from "@/domain/catalog/pricing";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { productImageAlt, productImageView, productSocialImagePath } from "@/lib/product-images";
import { publicFileExists } from "@/lib/public-files";
import {
  parseModelDescriptor,
  PROCEDURAL_FAMILIES,
  type ModelDescriptor,
  type ProceduralFamily,
} from "@/lib/three/model-descriptor";
import { FAMILY_PARAM_FIELDS } from "@/lib/three/model-params";
import { isValidEntityId } from "@/lib/validation/review";
import { beginRead } from "@/server/admin/access/read-guard";
import { parseFaqs, parseHighlights, parseSpecs, splitTags } from "@/server/catalog/json-columns";

import { buildPicturePlan, type PicturePlan } from "./picture-plan";
import { FAMILY_LABELS, isStoreVisible, productStockLevel, variantStockLevel } from "./shared";
import { productSheetAccess } from "./sheet-access";
import type {
  AdminModelSummary,
  AdminPictures,
  AdminPictureSlot,
  AdminProductFormOptions,
  AdminProductImage,
  AdminProductSheet,
  AdminProductSheetAccess,
  AdminStockLevel,
  AdminVariantRow,
} from "./types";

const VARIANT_ORDER = [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }] satisfies
  Prisma.ProductVariantOrderByWithRelationInput[];

const sheetSelect = {
  id: true,
  slug: true,
  name: true,
  tagline: true,
  description: true,
  materials: true,
  dimensions: true,
  weightGrams: true,
  status: true,
  isFeatured: true,
  badge: true,
  basePrice: true,
  compareAtPrice: true,
  tags: true,
  specs: true,
  highlights: true,
  faqs: true,
  model3d: true,
  seoTitle: true,
  seoDescription: true,
  socialImageUrl: true,
  picturesFingerprint: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  salesCount: true,
  ratingAverage: true,
  ratingCount: true,
  brand: { select: { id: true, name: true } },
  category: { select: { id: true, name: true } },
  collections: { select: { collectionId: true } },
  images: {
    orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true, url: true, alt: true, colorKey: true, width: true, height: true },
  },
  variants: {
    orderBy: VARIANT_ORDER,
    select: {
      id: true,
      sku: true,
      name: true,
      colorKey: true,
      colorName: true,
      colorHex: true,
      finish: true,
      size: true,
      price: true,
      compareAtPrice: true,
      isDefault: true,
      inventory: { select: { quantity: true, reserved: true, lowStockThreshold: true, allowBackorder: true } },
    },
  },
} satisfies Prisma.ProductSelect;

type SheetRow = Prisma.ProductGetPayload<{ select: typeof sheetSelect }>;

function toVariantRow(variant: SheetRow["variants"][number], product: SheetRow): AdminVariantRow {
  const inventory = variant.inventory;
  return {
    id: variant.id,
    sku: variant.sku,
    name: variant.name,
    colorKey: variant.colorKey,
    colorName: variant.colorName,
    colorHex: variant.colorHex,
    finish: variant.finish,
    size: variant.size,
    price: variant.price,
    compareAtPrice: variant.compareAtPrice,
    effectivePrice: getEffectivePrice(variant, product).price,
    stock: inventory?.quantity ?? 0,
    reserved: inventory?.reserved ?? 0,
    lowStockThreshold: inventory?.lowStockThreshold ?? 0,
    allowBackorder: inventory?.allowBackorder ?? false,
    stockLevel: variantStockLevel(inventory),
    isDefault: variant.isDefault,
  };
}

function isProceduralFamily(value: string): value is ProceduralFamily {
  return (PROCEDURAL_FAMILIES as readonly string[]).includes(value);
}

/** The descriptor as the sheet prints it: the family and its shape, or the model file. */
function summarizeModel(descriptor: ModelDescriptor | null): AdminModelSummary | null {
  if (!descriptor) return null;
  if (descriptor.kind === "gltf") return { kind: "gltf", src: descriptor.src };
  const params: Record<string, string | number | boolean> = descriptor.params;
  return {
    kind: "procedural",
    family: descriptor.family,
    familyLabel: isProceduralFamily(descriptor.family) ? FAMILY_LABELS[descriptor.family] : descriptor.family,
    params: { ...params },
    colorways: Object.entries(descriptor.colorways).map(([key, colorway]) => ({ key, hex: colorway.body })),
  };
}

/** The social card the store uses now: the one rendered in the admin, else the asset pipeline's file. */
function currentSocialImage(row: SheetRow): string | null {
  if (row.socialImageUrl) return row.socialImageUrl;
  const seeded = productSocialImagePath(row.slug);
  return publicFileExists(seeded) ? seeded : null;
}

function currentUrlOf(slot: PicturePlan["slots"][number], images: readonly AdminProductImage[], socialUrl: string | null): string | null {
  if (slot.kind === "social") return socialUrl;
  return images.find((image) => image.colorKey === slot.colorKey && productImageView(image) === slot.view)?.url ?? null;
}

/** The plan of the product's pictures, each slot with the picture it has now, and where the set stands. */
function describePictures(row: SheetRow): AdminPictures {
  const plan = buildPicturePlan(row);
  if (!plan) return { state: "unavailable", fingerprint: null, slots: [], missingColorNames: [] };
  const colorNames = new Map(row.variants.map((variant) => [variant.colorKey, variant.colorName]));
  const socialUrl = currentSocialImage(row);
  const slots = plan.slots.map((slot): AdminPictureSlot => {
    const colorName = colorNames.get(slot.colorKey) ?? slot.colorKey;
    return {
      ...slot,
      colorName,
      alt: slot.kind === "social" ? `${row.name}, social card` : productImageAlt(row.name, colorName, slot.view),
      currentUrl: currentUrlOf(slot, row.images, socialUrl),
    };
  });
  const cutouts = slots.filter((slot) => slot.kind === "cutout");
  const missingColorNames = [...new Set(cutouts.filter((slot) => slot.currentUrl === null).map((slot) => slot.colorName))];
  const hasAny = cutouts.some((slot) => slot.currentUrl !== null);
  const isStale = row.picturesFingerprint !== null && row.picturesFingerprint !== plan.fingerprint;
  const isComplete = slots.every((slot) => slot.currentUrl !== null);
  const state = !hasAny ? "none" : isStale ? "stale" : isComplete ? "current" : "incomplete";
  return { state, fingerprint: plan.fingerprint, slots, missingColorNames };
}

function toSheet(row: SheetRow, access: AdminProductSheetAccess): AdminProductSheet {
  const variants = row.variants.map((variant) => toVariantRow(variant, row));
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    description: row.description,
    materials: row.materials,
    dimensions: row.dimensions,
    weightGrams: row.weightGrams,
    status: row.status,
    isFeatured: row.isFeatured,
    badge: row.badge,
    brandId: row.brand.id,
    brandName: row.brand.name,
    categoryId: row.category.id,
    categoryName: row.category.name,
    basePrice: row.basePrice,
    compareAtPrice: row.compareAtPrice,
    tags: splitTags(row.tags),
    highlights: parseHighlights(row.highlights, row.slug),
    specs: parseSpecs(row.specs, row.slug),
    faqs: parseFaqs(row.faqs, row.slug),
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    collectionIds: row.collections.map((entry) => entry.collectionId),
    variants,
    images: row.images,
    model: summarizeModel(parseModelDescriptor(row.model3d)),
    pictures: describePictures(row),
    isVisible: isStoreVisible({ status: row.status, variantCount: variants.length }),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    salesCount: row.salesCount,
    ratingAverage: row.ratingAverage,
    ratingCount: row.ratingCount,
    access,
  };
}

/**
 * Everything the product sheet shows and edits, with what the signed-in staff member may change on
 * it, or null when no product has this id (any status: the admin sees drafts and archived products
 * too). Needs products.view. Request-time data: render it under <Suspense>.
 */
export async function getAdminProductSheet(productId: string): Promise<AdminProductSheet | null> {
  const staff = await beginRead("products.view");
  if (!isValidEntityId(productId)) return null;
  const row = await db.product.findUnique({ where: { id: productId }, select: sheetSelect });
  return row ? toSheet(row, productSheetAccess(staff.access, row.status)) : null;
}

/** Stock across a sheet's variants, as the list reads it. */
export function sheetStockLevel(sheet: AdminProductSheet): AdminStockLevel {
  return productStockLevel(sheet.variants.map((variant) => variant.stockLevel));
}

/** The family most products of each category are drawn with: the new-product form suggests it. */
function familiesByCategory(rows: ReadonlyArray<{ categoryId: string; model3d: Prisma.JsonValue }>): Record<string, string> {
  const tallies = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const descriptor = parseModelDescriptor(row.model3d);
    if (descriptor?.kind !== "procedural") continue;
    const tally = tallies.get(row.categoryId) ?? new Map<string, number>();
    tally.set(descriptor.family, (tally.get(descriptor.family) ?? 0) + 1);
    tallies.set(row.categoryId, tally);
  }
  const suggestions: Record<string, string> = {};
  for (const [categoryId, tally] of tallies) {
    const [family] = [...tally.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
    if (family) suggestions[categoryId] = family;
  }
  return suggestions;
}

/**
 * What the product forms choose from: categories, brands and collections, the catalogue's colours
 * (each key once, with the name and swatch the store already uses for it) and the 3D families. Needs
 * products.view, which both forms' pages hold (products.create brings it along).
 */
export async function getAdminProductFormOptions(): Promise<AdminProductFormOptions> {
  await beginRead("products.view");
  const [categories, brands, collections, colors, models] = await Promise.all([
    db.productCategory.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.collection.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, name: true, isFeatured: true },
    }),
    db.productVariant.findMany({
      distinct: ["colorKey"],
      orderBy: [{ colorName: "asc" }, { colorKey: "asc" }],
      select: { colorKey: true, colorName: true, colorHex: true },
    }),
    db.product.findMany({ select: { categoryId: true, model3d: true } }),
  ]);
  return {
    categories: categories.map((category) => ({ value: category.id, label: category.name })),
    brands: brands.map((brand) => ({ value: brand.id, label: brand.name })),
    collections: collections.map((collection) => ({
      value: collection.id,
      label: collection.name,
      isFeatured: collection.isFeatured,
    })),
    colors: colors.map((color) => ({ key: color.colorKey, name: color.colorName, hex: color.colorHex })),
    families: PROCEDURAL_FAMILIES.map((family) => ({ value: family, label: FAMILY_LABELS[family] })),
    familyParams: FAMILY_PARAM_FIELDS,
    familyByCategory: familiesByCategory(models),
  };
}
