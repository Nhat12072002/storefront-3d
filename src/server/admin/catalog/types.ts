/**
 * What the admin catalogue services return: plain, serialisable shapes (ISO dates, integer cents)
 * that the admin pages and their Client Components read. Type-only, so a Client Component may import
 * them with `import type`.
 */
import type { RenderCaptureOptions } from "@/components/three/render/render-capture";
import type { ProductFieldGroup } from "@/domain/access/product-groups";
import type { ProductRenderInput } from "@/components/three/render/render-input";
import type { ProductStatus } from "@/generated/prisma/enums";
import type { Money } from "@/lib/money";
import type { ProductImageView } from "@/lib/product-images";
import type { PictureKind } from "@/lib/product-pictures";
import type { FamilyParamField } from "@/lib/three/model-params";
import type { ProductFaq, ProductSpec } from "@/types/catalog";

/**
 * Stock as the admin reads it, per variant and per product: `out` when nothing can be sold, `low`
 * when a variant is at or under its threshold (a sold-out variant included), `in` otherwise.
 */
export type AdminStockLevel = "in" | "low" | "out";

/** One line of the product list. */
export interface AdminProductRow {
  id: string;
  slug: string;
  name: string;
  status: ProductStatus;
  categoryName: string;
  brandName: string;
  /** The hero cut-out of the default colour, or null before any picture exists. */
  thumbnailUrl: string | null;
  /** Lowest and highest price a variant sells at; equal when every variant costs the same. */
  minPrice: Money;
  maxPrice: Money;
  /** Units that can be sold now, across the variants (on hand minus reserved, never below zero). */
  stock: number;
  stockLevel: AdminStockLevel;
  variantCount: number;
  updatedAt: string;
}

/** A choice in a select: a record's id (or slug) and its name. */
export interface AdminOption {
  value: string;
  label: string;
}

export interface AdminCollectionOption extends AdminOption {
  isFeatured: boolean;
}

/** A colour of the catalogue: one key, one name, one swatch everywhere. */
export interface AdminColorOption {
  key: string;
  name: string;
  hex: string;
}

/** What the product forms choose from. */
export interface AdminProductFormOptions {
  categories: AdminOption[];
  brands: AdminOption[];
  collections: AdminCollectionOption[];
  colors: AdminColorOption[];
  /** The procedural 3D families, value = family key. */
  families: AdminOption[];
  /** Each family's shape parameters, by family key, as the model fields draw them. */
  familyParams: Record<string, readonly FamilyParamField[]>;
  /** The family most products of each category use, by category id: the new-product form's suggestion. */
  familyByCategory: Record<string, string>;
}

export interface AdminVariantRow {
  id: string;
  sku: string;
  name: string;
  colorKey: string;
  colorName: string;
  colorHex: string;
  finish: string | null;
  size: string | null;
  /** The variant's own prices; null means the product's. */
  price: Money | null;
  compareAtPrice: Money | null;
  /** What it sells at once the product's price fills in. */
  effectivePrice: Money;
  /** Units on the shelf (Inventory.quantity): below zero when backorders are owed. */
  stock: number;
  reserved: number;
  lowStockThreshold: number;
  allowBackorder: boolean;
  stockLevel: AdminStockLevel;
  isDefault: boolean;
}

export interface AdminProductImage {
  id: string;
  url: string;
  alt: string;
  colorKey: string | null;
  width: number;
  height: number;
}

export type AdminModelSummary =
  | {
      kind: "procedural";
      family: string;
      familyLabel: string;
      /** The shape parameters as stored, defaults included: "cupShape" → "oval", "wired" → false. */
      params: Record<string, string | number | boolean>;
      /** Colour keys that have a material palette, with the body colour. */
      colorways: Array<{ key: string; hex: string }>;
    }
  | { kind: "gltf"; src: string };

/**
 * Where the pictures stand against the product as it is now:
 * - `unavailable`: no 3D model (or no colour) to draw them from;
 * - `none`: nothing rendered yet;
 * - `stale`: rendered from another model, size or set of colours;
 * - `incomplete`: a colour or the social card has no picture (a colour added since, say);
 * - `current`: every picture of the plan is there and matches the product.
 */
export type AdminPicturesState = "unavailable" | "none" | "stale" | "incomplete" | "current";

/** One still of the product's pictures: what the renderer draws, and what the store shows there now. */
export interface AdminPictureSlot {
  /** "graphite-hero", "social". */
  id: string;
  kind: PictureKind;
  colorKey: string;
  colorName: string;
  view: ProductImageView;
  /** What a screen reader says for the picture: "Okuri A1 in Graphite, front view". */
  alt: string;
  /** The picture in the store for this slot now, or null. */
  currentUrl: string | null;
  /** What the renderer draws and how it encodes it (src/lib/product-pictures.ts). */
  input: ProductRenderInput;
  capture: RenderCaptureOptions;
}

export interface AdminPictures {
  state: AdminPicturesState;
  /** Of the plan below; a rendered set is saved with it. Null when there is nothing to draw. */
  fingerprint: string | null;
  slots: AdminPictureSlot[];
  /** Colours missing a cut-out of the plan, by name, in plan order (the social card aside). */
  missingColorNames: string[];
}

/**
 * What the signed-in staff member may change on this sheet, decided on the server from their role
 * (src/domain/access/product-groups.ts): modes, flags and the words of each lock, never the role's
 * key set. A locked group still shows, and posts its values unchanged; the save ignores it.
 */
export interface AdminProductSheetAccess {
  /**
   * "edit": the sheet saves, its locked groups as they are. "stock": a role that may count stock and
   * nothing else; the sheet is view only and the stock form saves the counts. "view": nothing saves.
   */
  mode: "edit" | "stock" | "view";
  /** The note above a sheet that does not save ("View only. Your role, Viewer, can't change products."). */
  viewOnlyNote: string | null;
  /** The LockedNote of each locked group, null when the role may change it. */
  locks: Readonly<Record<ProductFieldGroup, string | null>>;
  /**
   * The statuses the status choice offers: the current one and those the role may move it to. Empty
   * when the status is locked; then `locks.status` says why, as it does when only some moves are.
   */
  statuses: ProductStatus[];
  /** Archive in the header: products.archive. */
  canArchive: boolean;
  /** Add a variant: products.edit. The dialog asks for a price and first units only with the keys for them. */
  canAddVariant: boolean;
  canSetVariantPrice: boolean;
  canSetVariantStock: boolean;
  /** The LockedNote of the pictures' render and save buttons, null with products.pictures. */
  picturesLock: string | null;
}

/** Everything the product sheet shows and edits. */
export interface AdminProductSheet {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  materials: string;
  dimensions: string;
  weightGrams: number | null;
  status: ProductStatus;
  isFeatured: boolean;
  badge: string | null;
  brandId: string;
  brandName: string;
  categoryId: string;
  categoryName: string;
  basePrice: Money;
  compareAtPrice: Money | null;
  tags: string[];
  highlights: string[];
  specs: ProductSpec[];
  faqs: ProductFaq[];
  seoTitle: string | null;
  seoDescription: string | null;
  collectionIds: string[];
  variants: AdminVariantRow[];
  images: AdminProductImage[];
  model: AdminModelSummary | null;
  pictures: AdminPictures;
  /** On sale in the store right now: active, with at least one variant. */
  isVisible: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  salesCount: number;
  ratingAverage: number;
  ratingCount: number;
  /** What the signed-in staff member may change here. */
  access: AdminProductSheetAccess;
}

/** One line of the category list. */
export interface AdminCategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageUrl: string | null;
  position: number;
  parentId: string | null;
  parentName: string | null;
  /** Products filed directly under it, any status: a category holding one cannot be deleted. */
  productCount: number;
  /** Products on sale that the store counts for it: its own and its sub-categories'. */
  liveCount: number;
  childCount: number;
  /** Listed in the store's menu: a top-level category with something on sale. */
  isInMenu: boolean;
  /** Its page's cover picture and closing collection are chosen for this slug (listing-pictures.ts). */
  isArtDirected: boolean;
  updatedAt: string;
}

/** A write and the store's cache tags it made stale: the action expires them. */
export interface CatalogWrite<TData = undefined> {
  data: TData;
  expiredTags: string[];
}
