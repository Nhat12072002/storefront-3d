/**
 * Which editorial picture belongs to which listing. Pictures come only from EDITORIAL_IMAGES; the
 * mappings below are art direction (the cover of a category, the collection a category leads to).
 */
import { EDITORIAL_IMAGES, type EditorialImage, type EditorialImageId } from "@/config/editorial-images";
import { productImagePath } from "@/lib/product-images";

import type { PictureSource } from "./editorial-picture";

/** The all-products page opens on the line-up of the range. */
export const SHOP_PICTURE_ID: EditorialImageId = "about-lineup";

/** The collection band that interrupts the all-products grid. */
export const SHOP_BAND_COLLECTION = "analog-evening";

/** The collection each category page closes on: the room its products are most at home in. */
const CATEGORY_COLLECTIONS: Readonly<Record<string, string>> = {
  headphones: "studio-reference",
  earbuds: "travel-light",
  speakers: "small-rooms",
  "hi-fi": "analog-evening",
  accessories: "travel-light",
};

function isEditorialImageId(id: string): id is EditorialImageId {
  return Object.hasOwn(EDITORIAL_IMAGES, id);
}

export function categoryPictureId(categorySlug: string): EditorialImageId | null {
  const id = `category-${categorySlug}`;
  return isEditorialImageId(id) ? id : null;
}

export function collectionPictureId(collectionSlug: string): EditorialImageId | null {
  const id = `collection-${collectionSlug}`;
  return isEditorialImageId(id) ? id : null;
}

export function relatedCollectionSlug(categorySlug: string): string | null {
  return CATEGORY_COLLECTIONS[categorySlug] ?? null;
}

/**
 * The first product of a picture's scene as a cut-out, to stand in while the picture is rendered.
 * None on ink: transparent cut-outs of dark products vanish there. Decorative (empty alt): the
 * heading beside it already names what the picture shows.
 */
export function pictureStandIn(image: EditorialImage): PictureSource | null {
  const product = image.scene.products[0];
  if (!product || image.scene.ground === "ink") return null;
  return { src: productImagePath(product.slug, product.colorKey, "hero"), alt: "" };
}
