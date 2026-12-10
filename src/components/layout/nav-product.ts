import type { ProductCardDTO, ProductImageDTO } from "@/types/catalog";

import type { NavImage, NavProduct } from "./navigation-types";

function toNavImage(image: ProductImageDTO | null): NavImage | null {
  return image ? { src: image.url, alt: image.alt } : null;
}

/**
 * The few fields of a product card that the menus and the search overlay draw. Pure, so the server
 * (navigation data) and the client (search suggestions) map cards the same way.
 */
export function toNavProduct(card: ProductCardDTO): NavProduct {
  const image = toNavImage(card.image);
  return {
    id: card.id,
    slug: card.slug,
    name: card.name,
    brandName: card.brand.name,
    price: card.price,
    compareAtPrice: card.compareAtPrice,
    hasPriceRange: card.hasPriceRange,
    image,
    angleImage: toNavImage(card.hoverImage) ?? image,
  };
}
