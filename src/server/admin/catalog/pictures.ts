import "server-only";

import { createHash } from "node:crypto";

import { io } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth";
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

import { buildPicturePlan } from "./picture-plan";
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
  await requireAdmin();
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

/**
 * Save a rendered set as the product's pictures. The set must have been drawn from the product as it
 * is now (the fingerprint of its plan), name every slot of the plan once, and point at files uploaded
 * for this product that fit their slot. In one transaction the old pictures are replaced, the social
 * card and the fingerprint are recorded, and the product's files nothing points at any more are
 * deleted, except those an order shows in its history.
 *
 * Two saves of one product take turns: the transaction locks the product first, then checks the set's
 * files. Otherwise the second could point the product at files the first had just deleted and, on
 * PostgreSQL where the two run side by side, add its pictures next to the first's.
 */
export async function savePictures(
  productId: string,
  input: PicturesSaveInput,
): Promise<ActionResult<CatalogWrite<{ count: number }>>> {
  await requireAdmin();
  if (!isValidEntityId(productId)) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  await io();
  const product = await db.product.findUnique({ where: { id: productId }, select: saveSelect });
  if (!product) return fail("NOT_FOUND", PRODUCT_MISSING_MESSAGE);
  const plan = buildPicturePlan(product);
  if (!plan) return fail("CONFLICT", NO_MODEL_MESSAGE);
  if (plan.fingerprint !== input.fingerprint) return fail("CONFLICT", STALE_RENDER_MESSAGE);

  const hashBySlot = new Map(input.pictures.map((picture) => [picture.slot, picture.sha256]));
  if (!isCompleteSet(plan.slots, hashBySlot, input.pictures.length)) return fail("VALIDATION", INCOMPLETE_MESSAGE);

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

  const isSaved = await db.$transaction(async (tx) => {
    await lockRowsForUpdate(tx, "Product", [productId]);
    if (!(await filesFitSlots(tx, productId, plan.slots, hashBySlot))) return false;
    await tx.productImage.deleteMany({ where: { productId } });
    await tx.productImage.createMany({ data: rows });
    await tx.product.update({
      where: { id: productId },
      data: { socialImageUrl: social ? storedSocialImagePath(productId, hashOf(social)) : null, picturesFingerprint: plan.fingerprint },
    });
    const kept = new Set([...hashBySlot.values(), ...(await hashesInOrders(tx, productId))]);
    await tx.productMedia.deleteMany({ where: { productId, sha256: { notIn: [...kept] } } });
    return true;
  }, TRANSACTION_OPTIONS);
  if (!isSaved) return fail("CONFLICT", LOST_UPLOAD_MESSAGE);

  const isVisible = isStoreVisible({ status: product.status, variantCount: product.variants.length });
  const expiredTags = productWriteTags({ slugs: [product.slug], wasVisible: isVisible, isVisible });
  return ok({ data: { count: plan.slots.length }, expiredTags }, savedMessage(product.name, plan.slots.length, isVisible));
}
