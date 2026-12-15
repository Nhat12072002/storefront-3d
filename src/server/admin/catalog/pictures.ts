import "server-only";

import { createHash } from "node:crypto";

import { io } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  parseStoredPictureName,
  productImageAlt,
  storedPicturesPrefix,
  storedProductImagePath,
  storedSocialImagePath,
} from "@/lib/product-images";
import { checkPictureFile, PICTURE_RULES, type PictureSlot } from "@/lib/product-pictures";
import type { PicturesSaveInput } from "@/lib/validation/admin/catalog";
import { isValidEntityId } from "@/lib/validation/review";
import { lockRowsForUpdate } from "@/server/db/dialect";
import { fail, ok, type ActionResult } from "@/types/action";

import { buildPicturePlan, type PicturePlan } from "./picture-plan";
import { isStoreVisible, isUniqueConstraintViolation, productWriteTags, TRANSACTION_OPTIONS } from "./shared";
import type { CatalogWrite } from "./types";

/*
 * Pictures rendered in the admin. The browser draws each still of the plan (picture-plan.ts) and
 * uploads it on its own (storeRenderedPicture, through the upload route); nothing the store shows
 * changes until the whole set is saved (savePictures), which swaps the product's pictures in one
 * transaction and drops the files nothing points at any more.
 */

const PRODUCT_MISSING_MESSAGE = "This product no longer exists.";
const NO_MODEL_MESSAGE = "This product has no 3D model to draw its pictures from.";
const STALE_RENDER_MESSAGE =
  "The product changed while its pictures were rendering (its 3D model, size or colours). Render them again.";
const INCOMPLETE_MESSAGE = "Some pictures of the set are missing. Render them again.";
const LOST_UPLOAD_MESSAGE = "Some pictures did not arrive, or were replaced meanwhile. Render them again.";

const VARIANT_ORDER = [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }] satisfies
  Prisma.ProductVariantOrderByWithRelationInput[];

export interface UploadedPicture {
  /** SHA-256 of the bytes, hex: what the save names the file by. */
  sha256: string;
  byteSize: number;
}

function sha256Of(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Keep one rendered file of a product until its set is saved: a WebP cut-out or a JPEG social card,
 * checked from its bytes (format, pixel size, alpha, byte limit). The same bytes stored twice for a
 * product are one file, so rendering an unchanged product again stores nothing new.
 */
export async function storeRenderedPicture(
  productId: string,
  declaredType: string | null,
  bytes: Uint8Array,
): Promise<ActionResult<UploadedPicture>> {
  const auth = await authorize("products.pictures");
  if (!auth.ok) return auth;
  if (!isValidEntityId(productId)) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  const check = checkPictureFile(bytes, declaredType);
  if (!check.ok) return fail("VALIDATION", check.message);
  await io();
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);

  const sha256 = sha256Of(bytes);
  const known = await db.productMedia.findUnique({ where: { productId_sha256: { productId, sha256 } }, select: { id: true } });
  if (!known) {
    try {
      await db.productMedia.create({
        data: {
          productId,
          sha256,
          contentType: check.facts.contentType,
          width: check.facts.width,
          height: check.facts.height,
          byteSize: bytes.length,
          bytes: new Uint8Array(bytes),
        },
        select: { id: true },
      });
    } catch (error) {
      // The same file sent twice at once: the other request stored it.
      if (!isUniqueConstraintViolation(error)) throw error;
    }
  }
  return ok({ sha256, byteSize: bytes.length });
}

const saveSelect = {
  slug: true,
  name: true,
  status: true,
  dimensions: true,
  model3d: true,
  variants: { orderBy: VARIANT_ORDER, select: { colorKey: true, colorName: true, isDefault: true } },
} satisfies Prisma.ProductSelect;

/** Every slot of the plan named once, and nothing else. */
function isCompleteSet(slots: readonly PictureSlot[], hashBySlot: ReadonlyMap<string, string>, postedCount: number): boolean {
  return postedCount === hashBySlot.size && hashBySlot.size === slots.length && slots.every((slot) => hashBySlot.has(slot.id));
}

/** The content hashes of this product's stored pictures that orders kept in their item snapshot. */
async function hashesInOrders(tx: Prisma.TransactionClient, productId: string): Promise<string[]> {
  const items = await tx.orderItem.findMany({
    where: { productId, imageUrl: { startsWith: storedPicturesPrefix(productId) } },
    distinct: ["imageUrl"],
    select: { imageUrl: true },
  });
  return items.flatMap((item) => {
    const name = item.imageUrl ? parseStoredPictureName(item.imageUrl.slice(item.imageUrl.lastIndexOf("/") + 1)) : null;
    return name ? [name.sha256] : [];
  });
}

/**
 * Every slot's file was uploaded for this product and fits its slot (type and pixel size). Read inside
 * the save's transaction, once it holds the product: the save before it may have dropped the files.
 */
async function filesFitSlots(
  tx: Prisma.TransactionClient,
  productId: string,
  slots: readonly PictureSlot[],
  hashBySlot: ReadonlyMap<string, string>,
): Promise<boolean> {
  const media = await tx.productMedia.findMany({
    where: { productId, sha256: { in: [...new Set(hashBySlot.values())] } },
    select: { sha256: true, contentType: true, width: true, height: true },
  });
  const mediaByHash = new Map(media.map((file) => [file.sha256, file]));
  return slots.every((slot) => {
    const file = mediaByHash.get(hashBySlot.get(slot.id) ?? "");
    const rule = PICTURE_RULES[slot.kind];
    return file?.contentType === rule.contentType && file.width === rule.width && file.height === rule.height;
  });
}

function savedMessage(name: string, count: number, isVisible: boolean): string {
  const saved = `${count} pictures of ${name} are saved.`;
  return isVisible ? `${saved} The store shows them now.` : `${saved} The store shows them once it is published.`;
}

type SaveProduct = Prisma.ProductGetPayload<{ select: typeof saveSelect }>;

/** A set that passed every check, with the product as it is under the save's lock. */
interface CheckedSet {
  product: SaveProduct;
  plan: PicturePlan;
  hashBySlot: ReadonlyMap<string, string>;
}

/**
 * The checks of a save, run in its transaction once it holds the product, so they still hold when it
 * writes: the set was drawn from the product as it is now (the fingerprint of its plan), names every
 * slot of the plan once, and points at files uploaded for this product that fit their slot.
 */
async function checkSet(tx: Prisma.TransactionClient, productId: string, input: PicturesSaveInput): Promise<ActionResult<CheckedSet>> {
  const product = await tx.product.findUnique({ where: { id: productId }, select: saveSelect });
  if (!product) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  const plan = buildPicturePlan(product);
  if (!plan) return fail("CONFLICT", NO_MODEL_MESSAGE);
  if (plan.fingerprint !== input.fingerprint) return fail("CONFLICT", STALE_RENDER_MESSAGE);
  const hashBySlot = new Map(input.pictures.map((picture) => [picture.slot, picture.sha256]));
  if (!isCompleteSet(plan.slots, hashBySlot, input.pictures.length)) return fail("VALIDATION", INCOMPLETE_MESSAGE);
  if (!(await filesFitSlots(tx, productId, plan.slots, hashBySlot))) return fail("CONFLICT", LOST_UPLOAD_MESSAGE);
  return ok({ product, plan, hashBySlot });
}

/**
 * The old pictures are replaced, the social card and the fingerprint are recorded, and the product's
 * files nothing points at any more are deleted, except those an order shows in its history.
 */
async function replacePictures(tx: Prisma.TransactionClient, productId: string, { product, plan, hashBySlot }: CheckedSet): Promise<void> {
  const colorNames = new Map(product.variants.map((variant) => [variant.colorKey, variant.colorName]));
  const hashOf = (slot: PictureSlot) => hashBySlot.get(slot.id) ?? "";
  const cutouts = plan.slots.filter((slot) => slot.kind === "cutout");
  const social = plan.slots.find((slot) => slot.kind === "social");
  const rows = cutouts.map((slot, position) => ({
    productId,
    url: storedProductImagePath(productId, slot.colorKey, slot.view, hashOf(slot)),
    alt: productImageAlt(product.name, colorNames.get(slot.colorKey) ?? slot.colorKey, slot.view),
    colorKey: slot.colorKey,
    position,
    width: PICTURE_RULES.cutout.width,
    height: PICTURE_RULES.cutout.height,
  }));

  await tx.productImage.deleteMany({ where: { productId } });
  await tx.productImage.createMany({ data: rows });
  await tx.product.update({
    where: { id: productId },
    data: { socialImageUrl: social ? storedSocialImagePath(productId, hashOf(social)) : null, picturesFingerprint: plan.fingerprint },
  });
  const kept = new Set([...hashBySlot.values(), ...(await hashesInOrders(tx, productId))]);
  await tx.productMedia.deleteMany({ where: { productId, sha256: { notIn: [...kept] } } });
}

/**
 * Save a rendered set as the product's pictures: checked (checkSet), then written (replacePictures),
 * in one transaction.
 *
 * The transaction locks the product before it reads anything, so two saves of one product take turns,
 * and so does a save with a sheet edit that changes what the pictures are drawn from. Otherwise a save
 * could record a fingerprint the product no longer has, or point the product at files the save before
 * it had just deleted; and on PostgreSQL, where transactions run side by side, it could add its
 * pictures next to another save's.
 */
export async function savePictures(
  productId: string,
  input: PicturesSaveInput,
): Promise<ActionResult<CatalogWrite<{ count: number }>>> {
  const auth = await authorize("products.pictures");
  if (!auth.ok) return auth;
  if (!isValidEntityId(productId)) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  await io();
  const checked = await db.$transaction(async (tx) => {
    await lockRowsForUpdate(tx, "Product", [productId]);
    const set = await checkSet(tx, productId, input);
    if (set.ok) await replacePictures(tx, productId, set.data);
    return set;
  }, TRANSACTION_OPTIONS);
  if (!checked.ok) return checked;

  const { product, plan } = checked.data;
  const isVisible = isStoreVisible({ status: product.status, variantCount: product.variants.length });
  const expiredTags = productWriteTags({ slugs: [product.slug], wasVisible: isVisible, isVisible });
  return ok({ data: { count: plan.slots.length }, expiredTags }, savedMessage(product.name, plan.slots.length, isVisible));
}
