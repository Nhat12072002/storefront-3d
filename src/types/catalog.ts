/**
 * Catalog DTOs — the serializable shapes services return and components consume.
 * Rules: dates are ISO-8601 strings, money is integer cents, no Prisma model types leak past src/server.
 * Services may ADD optional fields; never rename or remove existing ones without updating all consumers.
 */
import type { ProductStatus } from "@/generated/prisma/enums";
import type { Money } from "@/lib/money";
import type { ModelDescriptor } from "@/lib/three/model-descriptor";

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock" | "backorder";

export interface BrandDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  origin: string | null;
  productCount: number;
}

export interface CategoryDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageUrl: string | null;
  parentSlug: string | null;
  position: number;
  productCount: number;
}

export interface CollectionDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageUrl: string | null;
  isFeatured: boolean;
  productCount: number;
}

export interface ProductImageDTO {
  id: string;
  url: string;
  alt: string;
  /** null = applies to every colour */
  colorKey: string | null;
  width: number;
  height: number;
  position: number;
}

export interface ProductColorOption {
  colorKey: string;
  colorName: string;
  colorHex: string;
  /** Primary image for this colour (drives swatch hover on cards). */
  imageUrl: string | null;
  /** First purchasable variant of this colour. */
  variantId: string;
  isAvailable: boolean;
}

export interface VariantDTO {
  id: string;
  sku: string;
  name: string;
  colorName: string;
  colorKey: string;
  colorHex: string;
  finish: string | null;
  size: string | null;
  /** Effective price: variant override or the product base price. */
  price: Money;
  /** Effective original price when on sale, else null. */
  compareAtPrice: Money | null;
  isDefault: boolean;
  stock: {
    status: StockStatus;
    /** Units that can be added to a cart right now (never negative). */
    available: number;
  };
}

/** Everything a product card, search suggestion or carousel tile needs. */
export interface ProductCardDTO {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  brand: { slug: string; name: string };
  category: { slug: string; name: string };
  /** Lowest effective variant price. */
  price: Money;
  /** Original price of that variant when discounted, else null. */
  compareAtPrice: Money | null;
  /** Whole percent off, or null when not on sale. */
  discountPercent: number | null;
  /** True when variants have different prices (cards then show "From $…"). */
  hasPriceRange: boolean;
  currency: string;
  /** Editorial badge such as "Limited edition". */
  badge: string | null;
  isNew: boolean;
  isBestSeller: boolean;
  ratingAverage: number;
  ratingCount: number;
  /** Aggregate across variants: in stock if any variant is. */
  stockStatus: StockStatus;
  image: ProductImageDTO | null;
  /** Second image shown on hover (another view of the default colour). */
  hoverImage: ProductImageDTO | null;
  colors: ProductColorOption[];
  sizes: string[];
  /** Variant added by one-tap "Add to cart"; cards open quick view instead when `requiresOptionChoice`. */
  defaultVariantId: string;
  /** True when the product has more than one size or finish, so the buyer must choose before adding. */
  requiresOptionChoice: boolean;
}

export interface ProductSpec {
  group: string;
  label: string;
  value: string;
}

export interface ProductFaq {
  question: string;
  answer: string;
}

export interface ProductDetailDTO extends ProductCardDTO {
  status: ProductStatus;
  description: string;
  materials: string;
  dimensions: string;
  weightGrams: number | null;
  specs: ProductSpec[];
  highlights: string[];
  faqs: ProductFaq[];
  images: ProductImageDTO[];
  /** Opaque 1200×630 card for Open Graph and JSON-LD; null before one is rendered. */
  socialImageUrl: string | null;
  variants: VariantDTO[];
  /** null when the product has no 3D representation → UI shows the image gallery only. */
  model3d: ModelDescriptor | null;
  tags: string[];
  collections: Array<{ slug: string; name: string }>;
  seoTitle: string | null;
  seoDescription: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface ReviewDTO {
  id: string;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export interface ReviewSummaryDTO {
  average: number;
  count: number;
  /** Index 0 = 1 star … index 4 = 5 stars. */
  distribution: [number, number, number, number, number];
}

// ───────────────────────────── Listing / search ─────────────────────────────

export const PRODUCT_SORTS = ["featured", "newest", "price-asc", "price-desc", "rating", "best-selling"] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const PRODUCT_SORT_LABELS: Record<ProductSort, string> = {
  featured: "Featured",
  newest: "Newest",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  rating: "Top rated",
  "best-selling": "Best selling",
};

export const DEFAULT_PAGE_SIZE = 12;

/** Normalized listing query (parsed from URL search params by src/lib/validation/listing.ts). */
export interface ProductListQuery {
  /** Free-text search. */
  q?: string;
  category?: string;
  collection?: string;
  brands?: string[];
  colors?: string[];
  sizes?: string[];
  /** Cents. */
  minPrice?: number;
  /** Cents. */
  maxPrice?: number;
  /** 1–5: products rated at least this. */
  minRating?: number;
  inStock?: boolean;
  onSale?: boolean;
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
}

export interface FacetOption {
  value: string;
  label: string;
  /** Matching products if this option were applied on top of the other active filters. */
  count: number;
  /** Swatch colour for colour facets. */
  hex?: string;
}

export interface ProductFacets {
  categories: FacetOption[];
  brands: FacetOption[];
  colors: FacetOption[];
  sizes: FacetOption[];
  /** Bounds of the price slider for the current category/search (cents). */
  priceRange: { min: Money; max: Money };
}

export interface ProductListResult {
  items: ProductCardDTO[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  facets: ProductFacets;
}

export interface SearchSuggestionsDTO {
  products: ProductCardDTO[];
  categories: Array<{ slug: string; name: string }>;
  brands: Array<{ slug: string; name: string }>;
  /** Query completions, most relevant first. */
  terms: string[];
}
