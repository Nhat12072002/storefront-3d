import "server-only";

import { io } from "next/cache";

import { STORE } from "@/config/store";
import { can } from "@/domain/access/can";
import { buildProductSearchText } from "@/domain/catalog/search";
import type { Prisma } from "@/generated/prisma/client";
import { ProductStatus } from "@/generated/prisma/enums";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { modelDescriptorSchema, parseModelDescriptor, type ModelDescriptor } from "@/lib/three/model-descriptor";
import {
  DUPLICATE_PRODUCT_SLUG_MESSAGE,
  DUPLICATE_SKU_MESSAGE,
  type ProductCreateInput,
  type VariantCreateInput,
} from "@/lib/validation/admin/catalog";
import { isValidEntityId } from "@/lib/validation/review";
import { splitTags } from "@/server/catalog/json-columns";
import { fail, ok, type ActionResult } from "@/types/action";

import { newModel, starterColorway } from "./model-choice";
import { buildPicturePlan, stampPicturesBefore } from "./picture-plan";
import {
  isStoreVisible,
  isUniqueConstraintViolation,
  productWriteTags,
  refuseFields,
  TRANSACTION_OPTIONS,
  type FieldErrors,
} from "./shared";
import type { AdminColorOption, CatalogWrite } from "./types";

const VARIANT_NAME_SEPARATOR = " · ";

const PRODUCT_MISSING_MESSAGE = "This product no longer exists.";
const UNKNOWN_COLOR_MESSAGE = "Choose a colour from the list";

/** A colour of the catalogue by key, with the name and swatch the store already shows for it. */
async function findCatalogColor(colorKey: string): Promise<AdminColorOption | null> {
  const variant = await db.productVariant.findFirst({
    where: { colorKey },
    select: { colorKey: true, colorName: true, colorHex: true },
  });
  return variant ? { key: variant.colorKey, name: variant.colorName, hex: variant.colorHex } : null;
}

/** "Graphite · Walnut · M": how the seed names a variant from its options. */
function variantName(color: AdminColorOption, options: { finish?: string | null; size?: string | null }): string {
  return [color.name, options.finish, options.size].filter(Boolean).join(VARIANT_NAME_SEPARATOR);
}

/**
 * The model with a colourway for `color` added when it lacks one, so the 3D view draws the new
 * colour instead of falling back to the first. The new colourway takes the materials of the first one
 * and the body colour of the swatch. Null when nothing changes (no model, a model file, a known colour).
 */
function withColorway(model3d: Prisma.JsonValue, color: AdminColorOption): ModelDescriptor | null {
  const descriptor = parseModelDescriptor(model3d);
  if (descriptor?.kind !== "procedural" || descriptor.colorways[color.key]) return null;
  const [template] = Object.values(descriptor.colorways);
  const colorway = template ? { ...template, body: color.hex } : starterColorway(color.hex);
  return modelDescriptorSchema.parse({ ...descriptor, colorways: { ...descriptor.colorways, [color.key]: colorway } });
}

function hasErrors(fieldErrors: FieldErrors): boolean {
  return Object.keys(fieldErrors).length > 0;
}

/** The fields that name a taken slug or SKU, read again after the database refused the write. */
async function takenFieldErrors(slug: string | null, sku: string): Promise<FieldErrors> {
  const [slugOwner, skuOwner] = await Promise.all([
    slug ? db.product.findUnique({ where: { slug }, select: { id: true } }) : null,
    db.productVariant.findUnique({ where: { sku }, select: { id: true } }),
  ]);
  const fieldErrors: FieldErrors = {};
  if (slugOwner) fieldErrors.slug = [DUPLICATE_PRODUCT_SLUG_MESSAGE];
  if (skuOwner) fieldErrors.sku = [DUPLICATE_SKU_MESSAGE];
  return fieldErrors;
}

/**
 * Create a product as a draft with what it needs to exist: name and slug, brand and category, the
 * base price, one variant with its stock, and a 3D model of the chosen family and shape. A draft is
 * never in the store, so nothing the store caches changes. The sheet fills in the rest before it is
 * published, and renders its pictures.
 */
export async function createProduct(input: ProductCreateInput): Promise<ActionResult<{ productId: string }>> {
  const auth = await authorize("products.create");
  if (!auth.ok) return auth;
  await io();
  const [brand, category, color, fieldErrors] = await Promise.all([
    db.brand.findUnique({ where: { id: input.brandId }, select: { name: true } }),
    db.productCategory.findUnique({ where: { id: input.categoryId }, select: { name: true } }),
    findCatalogColor(input.colorKey),
    takenFieldErrors(input.slug, input.sku),
  ]);
  if (!brand) fieldErrors.brandId = ["Choose a brand from the list"];
  if (!category) fieldErrors.categoryId = ["Choose a category from the list"];
  if (!color) fieldErrors.colorKey = [UNKNOWN_COLOR_MESSAGE];
  if (!brand || !category || !color || hasErrors(fieldErrors)) return refuseFields(fieldErrors);

  try {
    const product = await db.product.create({
      data: {
        slug: input.slug,
        name: input.name,
        tagline: "",
        description: "",
        status: ProductStatus.DRAFT,
        brandId: input.brandId,
        categoryId: input.categoryId,
        basePrice: input.basePrice,
        currency: STORE.currency,
        materials: "",
        dimensions: "",
        specs: [],
        highlights: [],
        faqs: [],
        model3d: newModel(input.model, [color]),
        searchText: buildProductSearchText({
          name: input.name,
          brandName: brand.name,
          categoryName: category.name,
          tags: [],
          colorNames: [color.name],
        }),
        variants: {
          create: {
            sku: input.sku,
            name: variantName(color, {}),
            colorName: color.name,
            colorKey: color.key,
            colorHex: color.hex,
            position: 0,
            isDefault: true,
            inventory: { create: { quantity: input.stock } },
          },
        },
      },
      select: { id: true },
    });
    return ok({ productId: product.id }, `${input.name} is saved as a draft.`);
  } catch (error) {
    if (!isUniqueConstraintViolation(error)) throw error;
    return refuseFields(await takenFieldErrors(input.slug, input.sku));
  }
}

const VARIANT_ORDER = [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }] satisfies
  Prisma.ProductVariantOrderByWithRelationInput[];

const addVariantSelect = {
  slug: true,
  name: true,
  status: true,
  tags: true,
  model3d: true,
  dimensions: true,
  picturesFingerprint: true,
  brand: { select: { name: true } },
  category: { select: { name: true } },
  variants: {
    orderBy: VARIANT_ORDER,
    select: { colorKey: true, colorName: true, finish: true, size: true, position: true, isDefault: true },
  },
  _count: { select: { images: true } },
} satisfies Prisma.ProductSelect;

type AddVariantProduct = Prisma.ProductGetPayload<{ select: typeof addVariantSelect }>;

function isSameOptions(a: { colorKey: string; finish: string | null; size: string | null }, b: typeof a): boolean {
  return a.colorKey === b.colorKey && (a.finish ?? "") === (b.finish ?? "") && (a.size ?? "") === (b.size ?? "");
}

function nextPosition(product: AddVariantProduct): number {
  return product.variants.reduce((highest, variant) => Math.max(highest, variant.position + 1), 0);
}

/**
 * Add a variant in one of the catalogue's colours, with an optional finish and size, its own SKU,
 * an optional price of its own and its stock. A colour new to the product also gets a colourway in
 * its 3D model, and the search text learns the colour's name. Its pictures then lack that colour:
 * the message says to render them again, and pictures without a fingerprint get the one they were
 * drawn from (see stampPicturesBefore).
 *
 * Adding a variant is a details change (products.edit). Its own price needs products.price and its
 * first units products.stock: without them the variant sells at the product's price and starts with
 * none on the shelf, whatever was posted.
 */
export async function addProductVariant(
  productId: string,
  posted: VariantCreateInput,
): Promise<ActionResult<CatalogWrite>> {
  const auth = await authorize("products.edit");
  if (!auth.ok) return auth;
  const { access } = auth.data;
  const input: VariantCreateInput = {
    ...posted,
    price: can(access, "products.price") ? posted.price : null,
    stock: can(access, "products.stock") ? posted.stock : 0,
  };
  if (!isValidEntityId(productId)) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  await io();
  const [product, color, fieldErrors] = await Promise.all([
    db.product.findUnique({ where: { id: productId }, select: addVariantSelect }),
    findCatalogColor(input.colorKey),
    takenFieldErrors(null, input.sku),
  ]);
  if (!product) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  if (!color) fieldErrors.colorKey = [UNKNOWN_COLOR_MESSAGE];
  const options = { colorKey: input.colorKey, finish: input.finish, size: input.size };
  if (color && product.variants.some((variant) => isSameOptions(variant, options))) {
    fieldErrors.colorKey = [`${product.name} already has a ${variantName(color, input)} variant`];
  }
  if (!color || hasErrors(fieldErrors)) return refuseFields(fieldErrors);

  const colorNames = [...new Set([...product.variants.map((variant) => variant.colorName), color.name])];
  const model = withColorway(product.model3d, color);
  const isDefault = product.variants.length === 0;
  const picturesBefore = buildPicturePlan(product);
  const picturesAfter = buildPicturePlan({
    model3d: model ?? product.model3d,
    dimensions: product.dimensions,
    variants: [...product.variants, { colorKey: color.key, isDefault }],
  });
  const hasPictures = product._count.images > 0;
  const stamp = stampPicturesBefore({ picturesFingerprint: product.picturesFingerprint, hasPictures }, picturesBefore, picturesAfter);
  try {
    await db.$transaction(async (tx) => {
      await tx.productVariant.create({
        data: {
          productId,
          sku: input.sku,
          name: variantName(color, input),
          colorName: color.name,
          colorKey: color.key,
          colorHex: color.hex,
          finish: input.finish,
          size: input.size,
          price: input.price,
          position: nextPosition(product),
          isDefault,
          inventory: { create: { quantity: input.stock } },
        },
      });
      await tx.product.update({
        where: { id: productId },
        data: {
          ...(model && { model3d: model }),
          ...stamp,
          searchText: buildProductSearchText({
            name: product.name,
            brandName: product.brand.name,
            categoryName: product.category.name,
            tags: splitTags(product.tags),
            colorNames,
          }),
        },
      });
    }, TRANSACTION_OPTIONS);
  } catch (error) {
    if (!isUniqueConstraintViolation(error)) throw error;
    return refuseFields({ sku: [DUPLICATE_SKU_MESSAGE] });
  }

  const variantCount = product.variants.length;
  const expiredTags = productWriteTags({
    slugs: [product.slug],
    wasVisible: isStoreVisible({ status: product.status, variantCount }),
    isVisible: isStoreVisible({ status: product.status, variantCount: variantCount + 1 }),
  });
  const isNewColor = !product.variants.some((variant) => variant.colorKey === color.key);
  const added = `${variantName(color, input)} is added to ${product.name}.`;
  const message = isNewColor && hasPictures ? `${added} Render its pictures again to draw it in ${color.name}.` : added;
  return ok({ data: undefined, expiredTags }, message);
}
