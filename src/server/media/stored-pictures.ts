import "server-only";

import { io } from "next/cache";

import { db } from "@/lib/db";
import { parseStoredPictureName, PRODUCT_IMAGE_CONTENT_TYPE, PRODUCT_SOCIAL_IMAGE_CONTENT_TYPE } from "@/lib/product-images";
import { isValidEntityId } from "@/lib/validation/review";

/**
 * The read side of the pictures rendered in the admin (ProductMedia): the bytes the media route
 * serves. Not cached by Next: a file is looked up once per instance and request, then browsers, the
 * image optimiser and any CDN keep it for a year, since its name is the hash of its bytes.
 *
 * Any product's files are served, a draft's too: the admin shows them before it is published, and a
 * name holds a 256-bit hash nobody can guess. Files of a product never point anywhere else.
 */

const CONTENT_TYPES = { webp: PRODUCT_IMAGE_CONTENT_TYPE, jpg: PRODUCT_SOCIAL_IMAGE_CONTENT_TYPE } as const;

export interface StoredPicture {
  sha256: string;
  contentType: string;
  byteSize: number;
  bytes: Uint8Array<ArrayBuffer>;
}

/** The parts of a media URL that name a file, or null when they cannot name one (nothing is read). */
export function parseStoredPictureRequest(productId: string, fileName: string): { productId: string; sha256: string; contentType: string } | null {
  const name = parseStoredPictureName(fileName);
  if (!name || !isValidEntityId(productId)) return null;
  return { productId, sha256: name.sha256, contentType: CONTENT_TYPES[name.extension] };
}

/** One stored picture of a product by its hash, or null when there is none of that type. */
export async function readStoredPicture(productId: string, fileName: string): Promise<StoredPicture | null> {
  const wanted = parseStoredPictureRequest(productId, fileName);
  if (!wanted) return null;
  await io();
  const file = await db.productMedia.findUnique({
    where: { productId_sha256: { productId: wanted.productId, sha256: wanted.sha256 } },
    select: { sha256: true, contentType: true, byteSize: true, bytes: true },
  });
  if (!file || file.contentType !== wanted.contentType) return null;
  return { ...file, bytes: new Uint8Array(file.bytes) };
}
