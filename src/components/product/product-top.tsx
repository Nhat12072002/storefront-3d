"use client";

import type { ProductDetailDTO } from "@/types/catalog";

import { ProductGallery } from "./product-gallery";
import { ProductPurchase } from "./product-purchase";
import { useSelectedVariant } from "./use-selected-variant";

/**
 * The top of the product page: the stage on the left, the buying column on the right (sticky on
 * wide screens, so the button stays in reach while the pictures are browsed). Both follow the
 * variant the URL names.
 */
export function ProductTop({ product }: { product: ProductDetailDTO }) {
  const [variant, selectVariant] = useSelectedVariant(product);

  return (
    <div className="grid grid-cols-4 gap-x-gutter gap-y-12 md:grid-cols-8 lg:grid-cols-12">
      <div className="col-span-4 md:col-span-8 lg:col-span-7">
        <ProductGallery product={product} variant={variant} />
      </div>
      <div className="col-span-4 md:col-span-6 lg:sticky lg:top-28 lg:col-span-4 lg:col-start-9 lg:self-start">
        <ProductPurchase product={product} variant={variant} onSelect={selectVariant} />
      </div>
    </div>
  );
}
