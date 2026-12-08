/**
 * ProductImage rows, exactly as the Images section of docs/CATALOG-PLAN.md describes: every view of the
 * default colour first, then the hero and three-quarter views of each other colour. Paths and alt text
 * come from src/lib/product-images.ts, the same helpers the image renderer uses to name its files.
 */
import type { Prisma } from "@/generated/prisma/client";
import {
  DEFAULT_COLOR_VIEWS,
  OTHER_COLOR_VIEWS,
  PRODUCT_IMAGE_SIZE,
  productImageAlt,
  productImagePath,
  type ProductImageView,
} from "@/lib/product-images";

import { COLORS, type ColorKey } from "../colors";
import { seedId } from "../support/ids";

import type { CatalogProduct } from "./catalog";

interface PlannedImage {
  colorKey: ColorKey;
  view: ProductImageView;
}

function planImages(product: CatalogProduct): PlannedImage[] {
  return product.seed.colorways.flatMap((colorway, index) =>
    (index === 0 ? DEFAULT_COLOR_VIEWS : OTHER_COLOR_VIEWS).map((view) => ({ colorKey: colorway.key, view })),
  );
}

export function buildImageRows(catalog: readonly CatalogProduct[]): Prisma.ProductImageCreateManyInput[] {
  return catalog.flatMap((product) =>
    planImages(product).map(({ colorKey, view }, position) => ({
      id: seedId("image", `${product.seed.slug}:${colorKey}:${view}`),
      productId: product.id,
      url: productImagePath(product.seed.slug, colorKey, view),
      alt: productImageAlt(product.seed.name, COLORS[colorKey].name, view),
      colorKey,
      position,
      width: PRODUCT_IMAGE_SIZE.width,
      height: PRODUCT_IMAGE_SIZE.height,
      createdAt: product.publishedAt,
    })),
  );
}
