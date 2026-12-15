import "server-only";

import { hasLiveView } from "@/components/three/viewer/viewer-support";
import { productImageAlt, productImagePath } from "@/lib/product-images";
import { pictureExists, publicFileExists } from "@/lib/public-files";
import { readAnatomyDots } from "@/lib/anatomy-dots";
import { anatomyStillPath } from "@/lib/showcase-stills";
import { productParts } from "@/lib/three/product-parts";
import type { ProductDetailDTO } from "@/types/catalog";

import type { AnatomyData } from "./anatomy-types";

/**
 * What an Anatomy drawing shows of a product, resolved on the server so the client island gets
 * plain values: the parts list (notes quoted from the catalogue), the live model when the product
 * has one, and the stills it falls back on, in one colour:
 * - the exploded still with its numbered dots (public/images/anatomy, rendered with the dots'
 *   positions beside it), shown at rest: reduced motion, no scripting, no WebGL;
 * - the angle still, the live view's first frame (the assembled pose) and the fallback when the
 *   exploded still is not rendered yet (then without dots).
 * Only over-ear headphones come apart (their cups' layers); nothing is drawn without a still.
 */

/** True for products whose model comes apart in an Anatomy drawing. */
function isOverEar(product: ProductDetailDTO): boolean {
  return product.model3d?.kind === "procedural" && product.model3d.family === "over-ear";
}

/**
 * The drawing of `product` in `colorKey` (the default variant's colour when absent or unknown),
 * or null when the product does not come apart or no still of it exists.
 */
export function loadAnatomyData(product: ProductDetailDTO, colorKey?: string): AnatomyData | null {
  const descriptor = product.model3d;
  if (!descriptor || descriptor.kind !== "procedural" || !isOverEar(product)) return null;
  const defaultVariant = product.variants.find((variant) => variant.id === product.defaultVariantId) ?? product.variants[0];
  const color =
    product.colors.find((candidate) => candidate.colorKey === colorKey) ??
    product.colors.find((candidate) => candidate.colorKey === defaultVariant?.colorKey) ??
    product.colors[0];
  if (!color) return null;

  const parts = productParts({ family: descriptor.family, specs: product.specs, materials: product.materials });
  const partNames = new Set(parts.map((entry) => entry.part));

  const angleSrc = productImagePath(product.slug, color.colorKey, "angle");
  const angleStill = pictureExists(angleSrc) ? { src: angleSrc, alt: productImageAlt(product.name, color.colorName, "angle") } : null;
  const explodedSrc = anatomyStillPath(product.slug, color.colorKey);
  const explodedStill = publicFileExists(explodedSrc)
    ? {
        src: explodedSrc,
        alt: `${product.name} in ${color.colorName}, taken apart: the right cup's layers drawn out along its axis`,
        dots: (readAnatomyDots(product.slug, color.colorKey)?.dots ?? [])
          .filter((dot) => partNames.has(dot.part))
          .map(({ part, x, y }) => ({ part, x, y })),
      }
    : null;
  if (!angleStill && !explodedStill) return null;

  return {
    product: { slug: product.slug, name: product.name, dimensions: product.dimensions },
    model: hasLiveView(descriptor) ? descriptor : null,
    color: { key: color.colorKey, name: color.colorName },
    parts,
    angleStill,
    explodedStill,
  };
}

/** True when the product page shows an Anatomy section (an over-ear product with a still). */
export function isAnatomyProduct(product: ProductDetailDTO): boolean {
  return loadAnatomyData(product) !== null;
}
