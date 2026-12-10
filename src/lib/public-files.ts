import "server-only";

import { existsSync } from "node:fs";
import path from "node:path";

import { isStoredPicturePath } from "@/lib/product-images";

const PUBLIC_DIR = path.join(process.cwd(), "public");

/**
 * Whether a file under /public exists, for a site path such as "/images/editorial/hero.jpg".
 * Pictures are rendered while the store runs, so a manifest can name a file that is not there yet;
 * callers use this to choose a fallback instead of shipping a broken image.
 */
export function publicFileExists(sitePath: string): boolean {
  return existsSync(path.join(PUBLIC_DIR, sitePath));
}

/**
 * Whether a product picture can be shown: one rendered in the admin lives in the database (its row
 * exists for as long as a ProductImage points at it), any other must be a file under /public.
 */
export function pictureExists(sitePath: string): boolean {
  return isStoredPicturePath(sitePath) || publicFileExists(sitePath);
}
