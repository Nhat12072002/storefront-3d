import "server-only";

import { io } from "next/cache";

import { can } from "@/domain/access/can";
import { forbiddenMessage } from "@/domain/access/messages";
import { allowedProductGroups, statusChangeRequirement, type ProductFieldGroup } from "@/domain/access/product-groups";
import { buildProductSearchText } from "@/domain/catalog/search";
import type { Prisma } from "@/generated/prisma/client";
import { ProductStatus } from "@/generated/prisma/enums";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseModelDescriptor, type ModelDescriptor } from "@/lib/three/model-descriptor";
import {
  DUPLICATE_PRODUCT_SLUG_MESSAGE,
  DUPLICATE_SKU_MESSAGE,
  publishRequirementErrors,
  type ProductSheetInput,
} from "@/lib/validation/admin/catalog";
import { isValidEntityId } from "@/lib/validation/review";
import type { StaffAccess } from "@/types/access";
import { fail, ok, type ActionError, type ActionResult } from "@/types/action";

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
import { SAVE_PRODUCT_REQUIREMENT } from "./sheet-access";
import { StaleStockError, staleStockRefusal, writeStock } from "./stock";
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
  tagline: true,
  description: true,
  materials: true,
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
type Groups = ReadonlySet<ProductFieldGroup>;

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

/**
 * What only the product itself decides: its status moves (with the status group), the copy an active
 * product needs (with the status or the content group) and its default variant (with the content
 * group). `sheet` is the sheet as written (asWritten), so a locked group's rules read stored values.
 */
function checkProductRules(current: CurrentProduct, sheet: ProductSheetInput, groups: Groups, fieldErrors: FieldErrors): void {
  if (groups.has("status")) {
    if (sheet.status === ProductStatus.ARCHIVED && current.status !== ProductStatus.ARCHIVED) {
      fieldErrors.status = ["Archive it with the Archive button at the top of the page"];
    }
    if (sheet.status === ProductStatus.ACTIVE && current.variants.length === 0) {
      fieldErrors.status = ["Add a variant before publishing"];
    }
  }
  // Checked against the status and the copy the save keeps: a role that may publish but not edit the
  // copy cannot put an empty page on sale by posting copy the save would not write.
  const isCopyChecked = groups.has("status") || groups.has("content");
  if (isCopyChecked && sheet.status === ProductStatus.ACTIVE) Object.assign(fieldErrors, publishRequirementErrors(sheet));
  if (!groups.has("content")) return;
  const isOwnVariant = current.variants.some((variant) => variant.id === sheet.defaultVariantId);
  if (current.variants.length > 0 && !isOwnVariant) fieldErrors.defaultVariantId = ["Choose the default variant"];
}

/** What writeVariants writes: SKUs and the default flag with the content group, own prices with the price group. */
interface VariantWrite {
  skus: boolean;
  prices: boolean;
}

/** SKUs, own prices and the default flag of the variants the sheet lists, as far as `write` allows. */
async function writeVariants(
  tx: Tx,
  productId: string,
  current: CurrentProduct,
  sheet: ProductSheetInput,
  write: VariantWrite,
): Promise<void> {
  if (!write.skus && !write.prices) return;
  const currentById = new Map(current.variants.map((variant) => [variant.id, variant]));
  const renamed = write.skus ? sheet.variants.filter((variant) => currentById.get(variant.id)?.sku !== variant.sku) : [];
  // Two variants trading SKUs would collide on the unique index halfway: release the old ones first.
  if (renamed.length > 1) {
    for (const variant of renamed) {
      await tx.productVariant.update({ where: { id: variant.id }, data: { sku: `~${variant.id}` } });
    }
  }
  for (const variant of sheet.variants) {
    const before = currentById.get(variant.id);
    if (!before) continue;
    const isSkuChange = write.skus && before.sku !== variant.sku;
    const isPriceChange = write.prices && (before.price !== variant.price || before.compareAtPrice !== variant.compareAtPrice);
    if (!isSkuChange && !isPriceChange) continue;
    await tx.productVariant.update({
      where: { id: variant.id },
      data: {
        ...(write.skus && { sku: variant.sku }),
        ...(write.prices && { price: variant.price, compareAtPrice: variant.compareAtPrice }),
      },
    });
  }
  if (!write.skus || !sheet.defaultVariantId) return;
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

/** What the content group writes besides the sheet's fields: the chosen model, the pictures' plans and the names search reads. */
interface ContentExtras {
  model: ModelDescriptor | null;
  plans: { before: PicturePlan | null; after: PicturePlan | null };
  names: { brandName: string; categoryName: string };
}

/** The product's own columns, each group's only when the role may change it (`content` is null without the content group). */
function productData(
  current: CurrentProduct,
  sheet: ProductSheetInput,
  groups: Groups,
  content: ContentExtras | null,
): Prisma.ProductUpdateInput {
  const colorNames = [...new Set(current.variants.map((variant) => variant.colorName))];
  const hasPictures = current._count.images > 0;
  const isFirstPublication = sheet.status === ProductStatus.ACTIVE && current.publishedAt === null;
  return {
    ...(content && {
      name: sheet.name,
      slug: sheet.slug,
      tagline: sheet.tagline,
      description: sheet.description,
      materials: sheet.materials,
      dimensions: sheet.dimensions,
      weightGrams: sheet.weightGrams,
      brand: { connect: { id: sheet.brandId } },
      category: { connect: { id: sheet.categoryId } },
      isFeatured: sheet.isFeatured,
      badge: sheet.badge,
      tags: sheet.tags.join(TAG_SEPARATOR),
      specs: sheet.specs,
      highlights: sheet.highlights,
      faqs: sheet.faqs,
      seoTitle: sheet.seoTitle,
      seoDescription: sheet.seoDescription,
      ...(content.model && { model3d: content.model }),
      ...stampPicturesBefore(
        { picturesFingerprint: current.picturesFingerprint, hasPictures },
        content.plans.before,
        content.plans.after,
      ),
      searchText: buildProductSearchText({ ...content.names, name: sheet.name, tags: sheet.tags, colorNames }),
    }),
    ...(groups.has("price") && { basePrice: sheet.basePrice, compareAtPrice: sheet.compareAtPrice }),
    ...(groups.has("status") && {
      status: sheet.status,
      // The first publication dates the product for the "New" flag; publishing it again later does not.
      ...(isFirstPublication && { publishedAt: new Date() }),
    }),
  };
}

/**
 * The sheet as this save writes it: a group the role may not change takes the stored values where the
 * rest of the save reads them (the status for the rules and the store's visibility; the name, slug and
 * copy for the message, the tags and the copy an active product needs), so a tampered or stale value
 * in a locked field changes nothing.
 */
function asWritten(current: CurrentProduct, sheet: ProductSheetInput, groups: Groups): ProductSheetInput {
  const { name, slug, tagline, description, materials, dimensions } = current;
  return {
    ...sheet,
    ...(!groups.has("status") && { status: current.status }),
    ...(!groups.has("content") && { name, slug, tagline, description, materials, dimensions }),
  };
}

/** The status move the sheet asks for, refused (FORBIDDEN) when the role lacks what it needs: publish, archive, or both. */
function checkStatusMove(access: StaffAccess, from: ProductStatus, to: ProductStatus): { ok: false; error: ActionError } | null {
  const requirement = statusChangeRequirement(from, to);
  return can(access, requirement) ? null : fail("FORBIDDEN", forbiddenMessage(access, requirement));
}

function savedMessage(name: string, visibility: { wasVisible: boolean; isVisible: boolean }): string {
  if (!visibility.wasVisible && visibility.isVisible) return `${name} is saved and on sale in the store.`;
  if (visibility.wasVisible && !visibility.isVisible) return `${name} is saved and no longer in the store.`;
  return `${name} is saved.`;
}

/** The content group's checks: brand, category and collections exist, slug and SKUs are free. Null without the group. */
async function checkContent(productId: string, sheet: ProductSheetInput, groups: Groups): Promise<References | null> {
  return groups.has("content") ? checkReferences(productId, sheet) : null;
}

/**
 * Save the product sheet: copy, price, merchandising, collections, the 3D model's family and shape,
 * and each variant's SKU, own prices and stock, in one transaction, as far as the role may change
 * them. The sheet posts every field, locked ones included; the save writes only the groups the role
 * holds (src/domain/access/product-groups.ts), so a locked field changes nothing whatever it posts,
 * and a status move also needs its own key (statusChangeRequirement). Stock is compared with what the
 * sheet was drawn with (see writeStock); publishing for the first time dates the product; the search
 * text is rebuilt from the new name, brand, category and tags. When the save changes what the
 * pictures are drawn from, the message asks for a new render. Archiving has its own action
 * (archiveProduct), with its own confirmation. Returns the slug and the store's cache tags the save
 * made stale.
 */
export async function saveProduct(
  productId: string,
  posted: ProductSheetInput,
): Promise<ActionResult<CatalogWrite<{ slug: string }>>> {
  const auth = await authorize(SAVE_PRODUCT_REQUIREMENT);
  if (!auth.ok) return auth;
  const { access } = auth.data;
  const groups = allowedProductGroups(access);
  if (!isValidEntityId(productId)) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  await io();
  const [current, references] = await Promise.all([
    db.product.findUnique({ where: { id: productId }, select: currentSelect }),
    checkContent(productId, posted, groups),
  ]);
  if (!current) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  if (posted.variants.some((variant) => !current.variants.some((own) => own.id === variant.id))) {
    return fail("CONFLICT", STALE_SHEET_MESSAGE);
  }
  const sheet = asWritten(current, posted, groups);
  if (sheet.status !== current.status) {
    const refusal = checkStatusMove(access, current.status, sheet.status);
    if (refusal) return refusal;
  }
  const fieldErrors: FieldErrors = { ...references?.fieldErrors };
  checkProductRules(current, sheet, groups, fieldErrors);
  if (Object.keys(fieldErrors).length > 0) return refuseFields(fieldErrors);
  let content: ContentExtras | null = null;
  if (references) {
    const { brandName, categoryName } = references;
    if (brandName === null || categoryName === null) return refuseFields(fieldErrors);
    const model = chosenModel(current, sheet);
    content = { model, plans: picturePlans(current, sheet, model), names: { brandName, categoryName } };
  }
  const data = productData(current, sheet, groups, content);

  try {
    await db.$transaction(async (tx) => {
      if (groups.has("stock")) await writeStock(tx, sheet.variants);
      await writeVariants(tx, productId, current, sheet, { skus: groups.has("content"), prices: groups.has("price") });
      if (groups.has("content")) await writeCollections(tx, productId, current, sheet.collectionIds);
      if (Object.keys(data).length > 0) await tx.product.update({ where: { id: productId }, data });
    }, TRANSACTION_OPTIONS);
  } catch (error) {
    if (error instanceof StaleStockError) return staleStockRefusal(error);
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
    collectionSlugs: references ? changedCollectionSlugs(current, references.collections) : [],
    ...visibility,
  });
  const plans = content?.plans;
  const isPictureChange = current._count.images > 0 && plans !== undefined && plans.before?.fingerprint !== plans.after?.fingerprint;
  const message = savedMessage(sheet.name, visibility);
  return ok({ data: { slug: sheet.slug }, expiredTags }, isPictureChange ? `${message} ${PICTURES_OUTDATED_NOTE}` : message);
}

/**
 * Take a product out of the store and out of the lists the store shows, keeping its record, its
 * orders and its reviews. Its sheet can put it back as a draft or active.
 */
export async function archiveProduct(productId: string): Promise<ActionResult<CatalogWrite>> {
  const auth = await authorize("products.archive");
  if (!auth.ok) return auth;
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
