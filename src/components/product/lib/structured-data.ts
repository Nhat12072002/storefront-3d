import type { Metadata } from "next";

import { routes } from "@/config/routes";
import { SITE_URL, STORE } from "@/config/store";
import { centsToDecimalString } from "@/lib/money";
import { PRODUCT_SOCIAL_IMAGE_SIZE } from "@/lib/product-images";
import type { ProductDetailDTO, StockStatus, VariantDTO } from "@/types/catalog";

import { getDefaultVariant, VARIANT_PARAM } from "./variant-selection";

const SCHEMA_CONTEXT = "https://schema.org";
const BEST_RATING = 5;
const WORST_RATING = 1;
/** A page's openGraph replaces the root layout's whole object, so the shared fields are restated. */
const OPEN_GRAPH_LOCALE = STORE.locale.replace("-", "_");

const AVAILABILITY: Record<StockStatus, string> = {
  in_stock: `${SCHEMA_CONTEXT}/InStock`,
  low_stock: `${SCHEMA_CONTEXT}/LimitedAvailability`,
  backorder: `${SCHEMA_CONTEXT}/BackOrder`,
  out_of_stock: `${SCHEMA_CONTEXT}/OutOfStock`,
};

function absoluteUrl(path: string): string {
  return `${SITE_URL}${path}`;
}

function productDescription(product: ProductDetailDTO): string {
  return product.seoDescription ?? product.tagline;
}

function toOffer(product: ProductDetailDTO, variant: VariantDTO) {
  return {
    "@type": "Offer",
    sku: variant.sku,
    name: `${product.name}, ${variant.name}`,
    url: absoluteUrl(`${routes.product(product.slug)}?${VARIANT_PARAM}=${encodeURIComponent(variant.id)}`),
    price: centsToDecimalString(variant.price),
    priceCurrency: product.currency,
    availability: AVAILABILITY[variant.stock.status],
    itemCondition: `${SCHEMA_CONTEXT}/NewCondition`,
  };
}

/** schema.org Product with one Offer per variant and the rating when there are reviews. */
export function productJsonLd(product: ProductDetailDTO) {
  const images = [...(product.socialImageUrl ? [product.socialImageUrl] : []), ...product.images.map((image) => image.url)];
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "Product",
    name: product.name,
    description: productDescription(product),
    sku: getDefaultVariant(product).sku,
    brand: { "@type": "Brand", name: product.brand.name },
    category: product.category.name,
    image: [...new Set(images)].map(absoluteUrl),
    url: absoluteUrl(routes.product(product.slug)),
    offers: product.variants.map((variant) => toOffer(product, variant)),
    ...(product.ratingCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: product.ratingAverage,
            reviewCount: product.ratingCount,
            bestRating: BEST_RATING,
            worstRating: WORST_RATING,
          },
        }
      : {}),
  };
}

/** Shop, category, product: the same trail the breadcrumbs show. */
export function breadcrumbJsonLd(product: ProductDetailDTO) {
  const trail = [
    { name: "Shop", path: routes.shop() },
    { name: product.category.name, path: routes.category(product.category.slug) },
    { name: product.name, path: routes.product(product.slug) },
  ];
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: trail.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      item: absoluteUrl(entry.path),
    })),
  };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so the text cannot close the tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Title, description, canonical URL and the opaque social card of a product page. A product whose
 * card is not rendered yet shares no picture rather than a broken one.
 */
export function productMetadata(product: ProductDetailDTO): Metadata {
  const title = product.seoTitle ?? product.name;
  const description = productDescription(product);
  const card = product.socialImageUrl ? { url: product.socialImageUrl, ...PRODUCT_SOCIAL_IMAGE_SIZE, alt: product.name } : null;
  return {
    title,
    description,
    alternates: { canonical: routes.product(product.slug) },
    openGraph: {
      type: "website",
      siteName: STORE.name,
      locale: OPEN_GRAPH_LOCALE,
      title,
      description,
      url: routes.product(product.slug),
      ...(card ? { images: [card] } : {}),
    },
    twitter: card ? { card: "summary_large_image", title, description, images: [card.url] } : { card: "summary", title, description },
  };
}
