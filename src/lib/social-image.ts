import "server-only";

import { editorialImage } from "@/config/editorial-images";
import { PRODUCT_SOCIAL_IMAGE_SIZE, productSocialImagePath } from "@/lib/product-images";
import { publicFileExists } from "@/lib/public-files";

/** A picture for og:image, with a path that metadataBase makes absolute. */
export interface SocialImage {
  url: string;
  width: number;
  height: number;
  alt: string;
}

/** The flagship: the editorial card shows it, and its product card stands in for that card. */
const FLAGSHIP_SLUG = "sotto-one";

/**
 * The picture shared with a link to the store when a page has none of its own: the editorial card
 * once it is rendered, else the flagship's product card, which the repository keeps under
 * public/images/og. The editorial pictures are rendered on demand, so a deploy can lack them, and
 * a link preview must never point at a URL that answers 404.
 */
export function storeSocialImage(): SocialImage {
  const editorial = editorialImage("og-base");
  if (publicFileExists(editorial.src)) {
    return { url: editorial.src, width: editorial.width, height: editorial.height, alt: editorial.alt };
  }
  return { url: productSocialImagePath(FLAGSHIP_SLUG), ...PRODUCT_SOCIAL_IMAGE_SIZE, alt: editorial.alt };
}
