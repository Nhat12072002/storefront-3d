import "server-only";

import type { ListingProduct, ListingVariant } from "@/domain/catalog/listing";
import { isNewArrival } from "@/domain/catalog/merchandising";
import { getEffectivePrice, summarizePrices } from "@/domain/catalog/pricing";
import { getBestStockStatus, getStockStatus, getVariantStock, isInStock, isPurchasable } from "@/domain/catalog/stock";
import { productImageView, productSocialImagePath } from "@/lib/product-images";
import { publicFileExists } from "@/lib/public-files";
import type {
  ProductCardDTO,
  ProductColorOption,
  ProductDetailDTO,
  ProductImageDTO,
  VariantDTO,
} from "@/types/catalog";

import { parseFaqs, parseHighlights, parseModel3d, parseSpecs, splitTags } from "./json-columns";
import type {
  ListingProductRow,
  ProductCardRow,
  ProductDetailRow,
  ProductImageRow,
  ProductVariantRow,
} from "./selects";

/** Facts a card needs that do not live on the product row itself. */
export interface CardContext {
  /** The clock reading used for the "New" flag. */
  now: Date;
  /** Ids of the current best sellers. */
  bestSellerIds: ReadonlySet<string>;
}

interface CardParts {
  card: ProductCardDTO;
  variants: VariantDTO[];
  images: ProductImageDTO[];
}

type ProductPrices = Pick<ProductCardRow, "basePrice" | "compareAtPrice">;

function toProductImageDTO(image: ProductImageRow): ProductImageDTO {
  return {
    id: image.id,
    url: image.url,
    alt: image.alt,
    colorKey: image.colorKey,
    width: image.width,
    height: image.height,
    position: image.position,
  };
}

function toVariantDTO(variant: ProductVariantRow, product: ProductPrices): VariantDTO {
  const { price, compareAtPrice } = getEffectivePrice(variant, product);
  return {
    id: variant.id,
    sku: variant.sku,
    name: variant.name,
    colorName: variant.colorName,
    colorKey: variant.colorKey,
    colorHex: variant.colorHex,
    finish: variant.finish,
    size: variant.size,
    price,
    compareAtPrice,
    isDefault: variant.isDefault,
    stock: getVariantStock(variant.inventory),
  };
}

function isVariantPurchasable(variant: VariantDTO): boolean {
  return isPurchasable(variant.stock.status);
}

function distinctValues(values: ReadonlyArray<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => value !== null))];
}

/**
 * The variant a one-tap "Add to cart" uses: the merchandised default while it can be bought,
 * otherwise the nearest variant that can (same colour first), so the button never adds a sold-out one
 * unless everything is sold out.
 */
function pickOneTapVariant(variants: readonly VariantDTO[], heroVariant: VariantDTO): VariantDTO {
  if (isVariantPurchasable(heroVariant)) return heroVariant;
  const purchasable = variants.filter(isVariantPurchasable);
  return purchasable.find((variant) => variant.colorKey === heroVariant.colorKey) ?? purchasable[0] ?? heroVariant;
}

/** The rendered "hero" view of a colour, or that colour's first image when it was uploaded by hand. */
function findColorImage(images: readonly ProductImageDTO[], colorKey: string): ProductImageDTO | null {
  const ofColor = images.filter((image) => image.colorKey === colorKey);
  return ofColor.find((image) => productImageView(image) === "hero") ?? ofColor[0] ?? null;
}

/** One entry per colour, in variant order, pointing at the first variant of that colour that can be bought. */
function buildColorOptions(variants: readonly VariantDTO[], images: readonly ProductImageDTO[]): ProductColorOption[] {
  const options = new Map<string, ProductColorOption>();
  for (const variant of variants) {
    const isAvailable = isVariantPurchasable(variant);
    const existing = options.get(variant.colorKey);
    if (!existing) {
      options.set(variant.colorKey, {
        colorKey: variant.colorKey,
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        imageUrl: findColorImage(images, variant.colorKey)?.url ?? null,
        variantId: variant.id,
        isAvailable,
      });
    } else if (!existing.isAvailable && isAvailable) {
      options.set(variant.colorKey, { ...existing, variantId: variant.id, isAvailable });
    }
  }
  return [...options.values()];
}

/** Images of the default colour plus the ones that apply to every colour; all images when none qualify. */
function getCardGallery(images: readonly ProductImageDTO[], colorKey: string): readonly ProductImageDTO[] {
  const gallery = images.filter((image) => image.colorKey === colorKey || image.colorKey === null);
  return gallery.length > 0 ? gallery : images;
}

function buildCardParts(row: ProductCardRow, context: CardContext): CardParts {
  const variants = row.variants.map((variant) => toVariantDTO(variant, row));
  const images = row.images.map(toProductImageDTO);
  const heroVariant = variants.find((variant) => variant.isDefault) ?? variants[0];
  const prices = summarizePrices(variants);
  if (!heroVariant || !prices) {
    // Unreachable through VISIBLE_PRODUCT_WHERE; a clear message beats a TypeError if a query forgets it.
    throw new Error(`Product "${row.slug}" has no variants and cannot be shown.`);
  }
  const [image = null, hoverImage = null] = getCardGallery(images, heroVariant.colorKey);
  const sizes = distinctValues(variants.map((variant) => variant.size));
  const finishes = distinctValues(variants.map((variant) => variant.finish));

  const card: ProductCardDTO = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    brand: { slug: row.brand.slug, name: row.brand.name },
    category: { slug: row.category.slug, name: row.category.name },
    price: prices.price,
    compareAtPrice: prices.compareAtPrice,
    discountPercent: prices.discountPercent,
    hasPriceRange: prices.hasPriceRange,
    currency: row.currency,
    badge: row.badge,
    isNew: isNewArrival(row.publishedAt, context.now),
    isBestSeller: context.bestSellerIds.has(row.id),
    ratingAverage: row.ratingAverage,
    ratingCount: row.ratingCount,
    stockStatus: getBestStockStatus(variants.map((variant) => variant.stock.status)),
    image,
    hoverImage,
    colors: buildColorOptions(variants, images),
    sizes,
    defaultVariantId: pickOneTapVariant(variants, heroVariant).id,
    requiresOptionChoice: sizes.length > 1 || finishes.length > 1,
  };
  return { card, variants, images };
}

export function toProductCardDTO(row: ProductCardRow, context: CardContext): ProductCardDTO {
  return buildCardParts(row, context).card;
}

/** The social card rendered in the admin, else the asset pipeline's file when it was rendered. */
function socialImageOf(row: Pick<ProductDetailRow, "slug" | "socialImageUrl">): string | null {
  if (row.socialImageUrl) return row.socialImageUrl;
  const seeded = productSocialImagePath(row.slug);
  return publicFileExists(seeded) ? seeded : null;
}

export function toProductDetailDTO(row: ProductDetailRow, context: CardContext): ProductDetailDTO {
  const { card, variants, images } = buildCardParts(row, context);
  return {
    ...card,
    status: row.status,
    description: row.description,
    materials: row.materials,
    dimensions: row.dimensions,
    weightGrams: row.weightGrams,
    specs: parseSpecs(row.specs, row.slug),
    highlights: parseHighlights(row.highlights, row.slug),
    faqs: parseFaqs(row.faqs, row.slug),
    images,
    socialImageUrl: socialImageOf(row),
    variants,
    model3d: parseModel3d(row.model3d, row.slug),
    tags: splitTags(row.tags),
    collections: row.collections.map(({ collection }) => ({ slug: collection.slug, name: collection.name })),
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toListingVariant(variant: ListingProductRow["variants"][number], product: ProductPrices): ListingVariant {
  const { price, compareAtPrice } = getEffectivePrice(variant, product);
  return {
    colorKey: variant.colorKey,
    colorName: variant.colorName,
    colorHex: variant.colorHex,
    size: variant.size,
    price,
    compareAtPrice,
    isInStock: isInStock(getStockStatus(variant.inventory)),
  };
}

/**
 * @param categorySlugs the product's category followed by its ancestors
 * @param collectionSlug the collection the listing is scoped to, if any (gives the curated position)
 */
export function toListingProduct(
  row: ListingProductRow,
  categorySlugs: readonly string[],
  collectionSlug: string | null,
): ListingProduct {
  const membership = row.collections.find((entry) => entry.collection.slug === collectionSlug);
  return {
    id: row.id,
    name: row.name,
    brand: { slug: row.brand.slug, name: row.brand.name },
    categorySlugs: [...categorySlugs],
    categoryName: row.category.name,
    tags: splitTags(row.tags),
    ratingAverage: row.ratingAverage,
    ratingCount: row.ratingCount,
    salesCount: row.salesCount,
    isFeatured: row.isFeatured,
    publishedAt: row.publishedAt?.getTime() ?? null,
    collectionPosition: membership?.position ?? null,
    variants: row.variants.map((variant) => toListingVariant(variant, row)),
  };
}
