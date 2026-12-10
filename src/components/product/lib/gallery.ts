import { productImageView, type ProductImageView } from "@/lib/product-images";
import type { ProductDetailDTO, ProductImageDTO } from "@/types/catalog";

import { getDefaultVariant } from "./variant-selection";

/** One picture of the product stage. `view` is null for a picture that was uploaded by hand. */
export interface GallerySlide {
  id: string;
  url: string;
  alt: string;
  view: ProductImageView | null;
  /** Short name of the view for the figure label ("Three-quarter"). */
  label: string;
}

export const VIEW_LABELS: Record<ProductImageView, string> = {
  hero: "Front",
  angle: "Three-quarter",
  side: "Profile",
  detail: "Detail",
};

function byPosition(first: ProductImageDTO, second: ProductImageDTO): number {
  return first.position - second.position;
}

function toSlide(image: ProductImageDTO, index: number): GallerySlide {
  // The rendered view a picture shows, read from its file name (src/lib/product-images.ts).
  const view = productImageView(image);
  return { id: image.id, url: image.url, alt: image.alt, view, label: view ? VIEW_LABELS[view] : `View ${index + 1}` };
}

/**
 * Pictures of one colour in catalog order, plus pictures that apply to every colour. Every colour has
 * its front and three-quarter views; the default colour also has the profile and the detail. A colour
 * without pictures borrows the default colour's, so the stage is never empty.
 */
export function gallerySlides(product: ProductDetailDTO, colorKey: string): GallerySlide[] {
  const ofColor = product.images.filter((image) => image.colorKey === colorKey || image.colorKey === null);
  const defaultColorKey = getDefaultVariant(product).colorKey;
  const images =
    ofColor.length > 0
      ? ofColor
      : product.images.filter((image) => image.colorKey === defaultColorKey || image.colorKey === null);
  return [...images].sort(byPosition).map((image, index) => toSlide(image, index));
}

/** A picture of the default colour in one view, for the editorial sections below the stage. */
export function defaultColorImage(product: ProductDetailDTO, view: ProductImageView): GallerySlide | null {
  const colorKey = getDefaultVariant(product).colorKey;
  const image = product.images.find((candidate) => candidate.colorKey === colorKey && productImageView(candidate) === view);
  return image ? { id: image.id, url: image.url, alt: image.alt, view, label: VIEW_LABELS[view] } : null;
}

/** Index of `view` among `slides`, or the first slide when this colour lacks that view. */
export function indexOfView(slides: readonly GallerySlide[], view: ProductImageView | null): number {
  const index = view ? slides.findIndex((slide) => slide.view === view) : -1;
  return Math.max(0, index);
}
