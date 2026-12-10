import {
  EDITORIAL_IMAGES,
  editorialImage,
  type EditorialGround,
  type EditorialImage,
  type EditorialImageId,
} from "@/config/editorial-images";

/**
 * Background classes for the four grounds. An editorial picture always sits in a box of its own
 * ground, so a file that is still being rendered (or fails) leaves a calm block of the right colour
 * instead of a hole, and a loaded picture shows no edge.
 */
export const GROUND_BACKGROUND: Record<EditorialGround, string> = {
  stone: "bg-stone",
  surface: "bg-surface",
  ink: "bg-band",
  blueprint: "bg-blueprint",
};

/**
 * Classes for an <img> that cover the browser's broken-image icon with the ground. Only an image
 * that failed to load renders ::after, so a picture that is still being rendered by the asset
 * pipeline leaves a clean block of its ground, and a loaded one is untouched.
 */
export const BROKEN_IMAGE_COVER: Record<EditorialGround, string> = {
  stone: "after:absolute after:inset-0 after:bg-stone after:content-['']",
  surface: "after:absolute after:inset-0 after:bg-surface after:content-['']",
  ink: "after:absolute after:inset-0 after:bg-band after:content-['']",
  blueprint: "after:absolute after:inset-0 after:bg-blueprint after:content-['']",
};

export function isEditorialImageId(id: string): id is EditorialImageId {
  return Object.hasOwn(EDITORIAL_IMAGES, id);
}

/** An editorial picture together with its manifest id (EditorialPicture takes the id). */
export type HomePicture = EditorialImage & { id: EditorialImageId };

/** The editorial picture of a category or collection ("category-headphones"), when the manifest has one. */
export function taxonomyPicture(kind: "category" | "collection", slug: string): HomePicture | null {
  const id = `${kind}-${slug}`;
  return isEditorialImageId(id) ? { ...editorialImage(id), id } : null;
}

/** CSS aspect-ratio of a picture, from its pixel size. */
export function aspectRatio(image: Pick<EditorialImage, "width" | "height">): string {
  return `${image.width} / ${image.height}`;
}
