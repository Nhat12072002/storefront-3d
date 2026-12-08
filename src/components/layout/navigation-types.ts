/**
 * Slim, serialisable shapes the shell's client components receive (mega menu, mobile sheet, search
 * overlay). They carry only what the menus draw, so the payload sent with every page stays small.
 * Built on the server by navigation-data.ts.
 */
import type { EditorialGround } from "@/config/editorial-images";
import type { Money } from "@/lib/money";

export interface NavImage {
  src: string;
  alt: string;
}

/** An opaque editorial picture; it must sit on a plate of its own ground. */
export interface NavPicture extends NavImage {
  width: number;
  height: number;
  ground: EditorialGround;
}

export interface NavProduct {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  price: Money;
  compareAtPrice: Money | null;
  hasPriceRange: boolean;
  /** Front view cut-out, for thumbnails. */
  image: NavImage | null;
  /** Three-quarter view cut-out, for large previews; the front view when there is none. */
  angleImage: NavImage | null;
}

export interface NavCategory {
  slug: string;
  name: string;
  description: string;
  productCount: number;
  picture: NavPicture | null;
  /** Best sellers of the category, best first. */
  products: NavProduct[];
}

export interface NavCollection {
  slug: string;
  name: string;
  description: string;
  productCount: number;
  isFeatured: boolean;
  picture: NavPicture | null;
  /** Best sellers of the collection, drawn on its plate when it has no picture. */
  products: NavProduct[];
}

export interface NavBrand {
  slug: string;
  name: string;
  origin: string | null;
  description: string;
  productCount: number;
  /** The brand's best seller, shown as its picture. */
  flagship: NavProduct | null;
}

export interface NavigationData {
  categories: NavCategory[];
  collections: NavCollection[];
  brands: NavBrand[];
  /** Best sellers, shown by the search overlay before anything is typed. */
  popularProducts: NavProduct[];
}
