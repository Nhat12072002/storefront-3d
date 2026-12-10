import "server-only";

import { io } from "next/cache";

import { buildProductSearchText } from "@/domain/catalog/search";
import type { Prisma } from "@/generated/prisma/client";
import { ProductStatus } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseModelDescriptor, type ModelDescriptor } from "@/lib/three/model-descriptor";
import {
  DUPLICATE_PRODUCT_SLUG_MESSAGE,
  DUPLICATE_SKU_MESSAGE,
  type ProductSheetInput,
} from "@/lib/validation/admin/catalog";
import { isValidEntityId } from "@/lib/validation/review";
import { compareLockOrder } from "@/server/db/dialect";
import { fail, ok, type ActionResult } from "@/types/action";

import { applyModelChoice } from "./model-choice";
import { buildPicturePlan, stampPicturesBefore, type PicturePlan } from "./picture-plan";
import {
  isStoreVisible,
  isUniqueConstraintViolation,
  productWriteTags,
  refuseFields,
  TRANSACTION_OPTIONS,
  type FieldErrors,
} from "./shared";
import type { CatalogWrite } from "./types";

type Tx = Prisma.TransactionClient;

const VARIANT_ORDER = [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }] satisfies
  Prisma.ProductVariantOrderByWithRelationInput[];

const PRODUCT_MISSING_MESSAGE = "This product no longer exists.";
const PICTURES_OUTDATED_NOTE = "Its pictures no longer match it: render them again.";
const STALE_SHEET_MESSAGE = "This product changed while you were editing it. The sheet now shows it as it is: check your changes and save again.";
const TAG_SEPARATOR = ",";

const currentSelect = {
  slug: true,
  name: true,
  status: true,
  publishedAt: true,
  model3d: true,
  dimensions: true,
  picturesFingerprint: true,
  variants: {
    orderBy: VARIANT_ORDER,
    select: {
      id: true,
      sku: true,
      colorKey: true,
      colorName: true,
      colorHex: true,
      isDefault: true,
      price: true,
      compareAtPrice: true,
    },
  },
  collections: { select: { collectionId: true, collection: { select: { slug: true } } } },
  _count: { select: { images: true } },
} satisfies Prisma.ProductSelect;

type CurrentProduct = Prisma.ProductGetPayload<{ select: typeof currentSelect }>;
type SheetVariant = ProductSheetInput["variants"][number];

/** The stock of a variant moved (an order came in) between drawing the sheet and saving it. */
class StaleStockError extends Error {
  constructor(
    readonly index: number,
    readonly quantity: number,
  ) {
    super("Stock changed while the sheet was open");
  }
}

interface References {
  brandName: string | null;
  categoryName: string | null;
  /** The chosen collections that exist, with their slugs. */
  collections: Array<{ id: string; slug: string }>;
  fieldErrors: FieldErrors;
}

/** Brand, category and collections exist; the slug and every SKU are free or already this product's. */
async function checkReferences(productId: string, sheet: ProductSheetInput): Promise<References> {
  const skus = sheet.variants.map((variant) => variant.sku);
  const [brand, category, collections, slugOwner, skuOwners] = await Promise.all([
    db.brand.findUnique({ where: { id: sheet.brandId }, select: { name: true } }),
    db.productCategory.findUnique({ where: { id: sheet.categoryId }, select: { name: true } }),
    db.collection.findMany({ where: { id: { in: sheet.collectionIds } }, select: { id: true, slug: true } }),
    db.product.findUnique({ where: { slug: sheet.slug }, select: { id: true } }),
    db.productVariant.findMany({ where: { sku: { in: skus } }, select: { id: true, sku: true } }),
  ]);
  const fieldErrors: FieldErrors = {};
  if (!brand) fieldErrors.brandId = ["Choose a brand from the list"];
  if (!category) fieldErrors.categoryId = ["Choose a category from the list"];
  if (collections.length !== new Set(sheet.collectionIds).size) fieldErrors.collectionIds = ["Choose collections from the list"];
  if (slugOwner && slugOwner.id !== productId) fieldErrors.slug = [DUPLICATE_PRODUCT_SLUG_MESSAGE];
  const skuOwnerById = new Map(skuOwners.map((owner) => [owner.sku, owner.id]));
  sheet.variants.forEach((variant, index) => {
    const ownerId = skuOwnerById.get(variant.sku);
    if (ownerId && ownerId !== variant.id) fieldErrors[`variants.${index}.sku`] = [DUPLICATE_SKU_MESSAGE];
  });
  return { brandName: brand?.name ?? null, categoryName: category?.name ?? null, collections, fieldErrors };
}

/** What only the product itself decides: its status moves and its default variant. */
function checkProductRules(current: CurrentProduct, sheet: ProductSheetInput, fieldErrors: FieldErrors): void {
  if (sheet.status === ProductStatus.ARCHIVED && current.status !== ProductStatus.ARCHIVED) {
    fieldErrors.status = ["Archive it with the Archive button at the top of the page"];
  }
  if (sheet.status === ProductStatus.ACTIVE && current.variants.length === 0) {
    fieldErrors.status = ["Add a variant before publishing"];
  }
  const isOwnVariant = current.variants.some((variant) => variant.id === sheet.defaultVariantId);
  if (current.variants.length > 0 && !isOwnVariant) fieldErrors.defaultVariantId = ["Choose the default variant"];
}

/**
 * Units on the shelf, written only where the sheet changed them and only if they are still what the
 * sheet was drawn with: a checkout that took units in between makes the save stop rather than
 * silently overwrite the count. Rows are written in variant id order, as checkout takes them (see
 * writeOrder in src/server/checkout/order-transaction.ts), so a save and a checkout never deadlock.
 */
async function writeStock(tx: Tx, variants: readonly SheetVariant[]): Promise<void> {
  const inLockOrder = [...variants.entries()].sort(([, a], [, b]) => compareLockOrder(a.id, b.id));
  for (const [index, variant] of inLockOrder) {
    if (variant.stock === variant.stockWas) continue;
    const written = await tx.inventory.updateMany({
      where: { variantId: variant.id, quantity: variant.stockWas },
      data: { quantity: variant.stock },
    });
    if (written.count === 1) continue;
    const inventory = await tx.inventory.findUnique({ where: { variantId: variant.id }, select: { quantity: true } });
    if (!inventory && variant.stockWas === 0) {
      await tx.inventory.create({ data: { variantId: variant.id, quantity: variant.stock } });
      continue;
    }
    throw new StaleStockError(index, inventory?.quantity ?? 0);
  }
}

/** SKUs, own prices and the default flag of the variants the sheet lists. */
async function writeVariants(tx: Tx, productId: string, current: CurrentProduct, sheet: ProductSheetInput): Promise<void> {
  const currentById = new Map(current.variants.map((variant) => [variant.id, variant]));
  const renamed = sheet.variants.filter((variant) => currentById.get(variant.id)?.sku !== variant.sku);
  // Two variants trading SKUs would collide on the unique index halfway: release the old ones first.
  if (renamed.length > 1) {
    for (const variant of renamed) {
      await tx.productVariant.update({ where: { id: variant.id }, data: { sku: `~${variant.id}` } });
    }
  }
  for (const variant of sheet.variants) {
    const before = currentById.get(variant.id);
    if (before?.sku === variant.sku && before.price === variant.price && before.compareAtPrice === variant.compareAtPrice) {
      continue;
    }
    await tx.productVariant.update({
      where: { id: variant.id },
      data: { sku: variant.sku, price: variant.price, compareAtPrice: variant.compareAtPrice },
    });
  }
  if (!sheet.defaultVariantId) return;
  await tx.productVariant.updateMany({
    where: { productId, isDefault: true, id: { not: sheet.defaultVariantId } },
    data: { isDefault: false },
  });
  await tx.productVariant.update({ where: { id: sheet.defaultVariantId }, data: { isDefault: true } });
}

/** Leaves the collections no longer chosen; joins the new ones at the end of their curated order. */
async function writeCollections(tx: Tx, productId: string, current: CurrentProduct, chosen: readonly string[]): Promise<void> {
  const currentIds = new Set(current.collections.map((entry) => entry.collectionId));
  const leaving = [...currentIds].filter((id) => !chosen.includes(id));
  if (leaving.length > 0) {
    await tx.collectionProduct.deleteMany({ where: { productId, collectionId: { in: leaving } } });
  }
  for (const collectionId of new Set(chosen)) {
    if (currentIds.has(collectionId)) continue;
    const last = await tx.collectionProduct.aggregate({ where: { collectionId }, _max: { position: true } });
    await tx.collectionProduct.create({ data: { collectionId, productId, position: (last._max.position ?? -1) + 1 } });
  }
}

/** Collections the product joined or left: their own pages change. */
function changedCollectionSlugs(current: CurrentProduct, chosen: References["collections"]): string[] {
  const chosenIds = new Set(chosen.map((collection) => collection.id));
  const currentIds = new Set(current.collections.map((entry) => entry.collectionId));
  const left = current.collections.filter((entry) => !chosenIds.has(entry.collectionId)).map((entry) => entry.collection.slug);
  const joined = chosen.filter((collection) => !currentIds.has(collection.id)).map((collection) => collection.slug);
  return [...left, ...joined];
}

/** The model the sheet chose, or null when it leaves the model as it is (a model file, no choice posted). */
function chosenModel(current: CurrentProduct, sheet: ProductSheetInput): ModelDescriptor | null {
  if (!sheet.model) return null;
  const colors = [...new Map(current.variants.map((variant) => [variant.colorKey, variant.colorHex]))].map(([key, hex]) => ({ key, hex }));
  return applyModelChoice(parseModelDescriptor(current.model3d), sheet.model, colors);
}

/** The pictures' plan before the save and after it: what they are drawn from may change with the model, size or default colour. */
function picturePlans(current: CurrentProduct, sheet: ProductSheetInput, model: ModelDescriptor | null) {
  const variants = current.variants.map((variant) => ({
    colorKey: variant.colorKey,
    isDefault: sheet.defaultVariantId ? variant.id === sheet.defaultVariantId : variant.isDefault,
  }));
  return {
    before: buildPicturePlan(current),
    after: buildPicturePlan({ model3d: model ?? current.model3d, dimensions: sheet.dimensions, variants }),
  };
}

interface ProductDataExtras {
  model: ModelDescriptor | null;
  plans: { before: PicturePlan | null; after: PicturePlan | null };
}

function productData(
  current: CurrentProduct,
  sheet: ProductSheetInput,
  names: { brandName: string; categoryName: string },
  { model, plans }: ProductDataExtras,
): Prisma.ProductUpdateInput {
  const colorNames = [...new Set(current.variants.map((variant) => variant.colorName))];
  const hasPictures = current._count.images > 0;
  const isFirstPublication = sheet.status === ProductStatus.ACTIVE && current.publishedAt === null;
  return {
    name: sheet.name,
    slug: sheet.slug,
    tagline: sheet.tagline,
    description: sheet.description,
    materials: sheet.materials,
    dimensions: sheet.dimensions,
    weightGrams: sheet.weightGrams,
    brand: { connect: { id: sheet.brandId } },
    category: { connect: { id: sheet.categoryId } },
    status: sheet.status,
    isFeatured: sheet.isFeatured,
    badge: sheet.badge,
    basePrice: sheet.basePrice,
    compareAtPrice: sheet.compareAtPrice,
    tags: sheet.tags.join(TAG_SEPARATOR),
    specs: sheet.specs,
    highlights: sheet.highlights,
    faqs: sheet.faqs,
    seoTitle: sheet.seoTitle,
    seoDescription: sheet.seoDescription,
    ...(model && { model3d: model }),
    ...stampPicturesBefore({ picturesFingerprint: current.picturesFingerprint, hasPictures }, plans.before, plans.after),
    // The first publication dates the product for the "New" flag; publishing it again later does not.
    ...(isFirstPublication && { publishedAt: new Date() }),
    searchText: buildProductSearchText({ ...names, name: sheet.name, tags: sheet.tags, colorNames }),
  };
}

function savedMessage(name: string, visibility: { wasVisible: boolean; isVisible: boolean }): string {
  if (!visibility.wasVisible && visibility.isVisible) return `${name} is saved and on sale in the store.`;
  if (visibility.wasVisible && !visibility.isVisible) return `${name} is saved and no longer in the store.`;
  return `${name} is saved.`;
}

/**
 * Save the product sheet: copy, price, merchandising, collections, the 3D model's family and shape,
 * and each variant's SKU, own prices and stock, in one transaction. Stock is compared with what the
 * sheet was drawn with (see writeStock); publishing for the first time dates the product; the search
 * text is rebuilt from the new name, brand, category and tags. When the save changes what the
 * pictures are drawn from, the message asks for a new render. Archiving has its own action
 * (archiveProduct), with its own confirmation. Returns the slug and the store's cache tags the save
 * made stale.
 */
export async function saveProduct(
  productId: string,
  sheet: ProductSheetInput,
): Promise<ActionResult<CatalogWrite<{ slug: string }>>> {
  await requireAdmin();
  if (!isValidEntityId(productId)) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  await io();
  const [current, references] = await Promise.all([
    db.product.findUnique({ where: { id: productId }, select: currentSelect }),
    checkReferences(productId, sheet),
  ]);
  if (!current) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  if (sheet.variants.some((variant) => !current.variants.some((own) => own.id === variant.id))) {
    return fail("CONFLICT", STALE_SHEET_MESSAGE);
  }
  const { brandName, categoryName, fieldErrors } = references;
  checkProductRules(current, sheet, fieldErrors);
  if (brandName === null || categoryName === null || Object.keys(fieldErrors).length > 0) return refuseFields(fieldErrors);
  const model = chosenModel(current, sheet);
  const plans = picturePlans(current, sheet, model);

  try {
    await db.$transaction(async (tx) => {
      await writeStock(tx, sheet.variants);
      await writeVariants(tx, productId, current, sheet);
      await writeCollections(tx, productId, current, sheet.collectionIds);
      await tx.product.update({
        where: { id: productId },
        data: productData(current, sheet, { brandName, categoryName }, { model, plans }),
      });
    }, TRANSACTION_OPTIONS);
  } catch (error) {
    if (error instanceof StaleStockError) {
      return fail("CONFLICT", "Stock changed while you were editing.", {
        [`variants.${error.index}.stock`]: [
          `An order changed this to ${error.quantity} while you were editing. Check the count and save again.`,
        ],
      });
    }
    if (!isUniqueConstraintViolation(error)) throw error;
    const { fieldErrors: takenErrors } = await checkReferences(productId, sheet);
    return Object.keys(takenErrors).length > 0 ? refuseFields(takenErrors) : fail("CONFLICT", STALE_SHEET_MESSAGE);
  }

  const variantCount = current.variants.length;
  const visibility = {
    wasVisible: isStoreVisible({ status: current.status, variantCount }),
    isVisible: isStoreVisible({ status: sheet.status, variantCount }),
  };
  const expiredTags = productWriteTags({
    slugs: [current.slug, sheet.slug],
    collectionSlugs: changedCollectionSlugs(current, references.collections),
    ...visibility,
  });
  const isPictureChange = current._count.images > 0 && plans.before?.fingerprint !== plans.after?.fingerprint;
  const message = savedMessage(sheet.name, visibility);
  return ok({ data: { slug: sheet.slug }, expiredTags }, isPictureChange ? `${message} ${PICTURES_OUTDATED_NOTE}` : message);
}

/**
 * Take a product out of the store and out of the lists the store shows, keeping its record, its
 * orders and its reviews. Its sheet can put it back as a draft or active.
 */
export async function archiveProduct(productId: string): Promise<ActionResult<CatalogWrite>> {
  await requireAdmin();
  if (!isValidEntityId(productId)) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  await io();
  const product = await db.product.findUnique({
    where: { id: productId },
    select: {
      name: true,
      slug: true,
      status: true,
      _count: { select: { variants: true } },
      collections: { select: { collection: { select: { slug: true } } } },
    },
  });
  if (!product) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  if (product.status === ProductStatus.ARCHIVED) {
    return ok({ data: undefined, expiredTags: [] }, `${product.name} is already archived.`);
  }

  await db.product.update({ where: { id: productId }, data: { status: ProductStatus.ARCHIVED } });
  const wasVisible = isStoreVisible({ status: product.status, variantCount: product._count.variants });
  const expiredTags = productWriteTags({
    slugs: [product.slug],
    collectionSlugs: product.collections.map((entry) => entry.collection.slug),
    wasVisible,
    isVisible: false,
  });
  const message = wasVisible ? `${product.name} is archived. The store no longer shows it.` : `${product.name} is archived.`;
  return ok({ data: undefined, expiredTags }, message);
}
