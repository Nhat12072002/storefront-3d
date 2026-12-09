import "server-only";

import { unstable_rethrow } from "next/navigation";

import { listingSearchParams, routes } from "@/config/routes";
import { productImagePath } from "@/lib/product-images";
import { publicFileExists } from "@/lib/public-files";
import { getAllProductSlugs, getBrands, getProductCardsBySlugs } from "@/server/catalog";
import type { BrandDTO, ProductCardDTO } from "@/types/catalog";

/** The opening plate: one piece from each maker, in a colour that reads on the surface ground. Art direction. */
const PLATE_PIECES = [
  { slug: "calder-lantern", colorKey: "clay" },
  { slug: "halde-atelier", colorKey: "bone" },
  { slug: "nordhavn-m1", colorKey: "black" },
  { slug: "okuri-kumo", colorKey: "walnut" },
  { slug: "sotto-radio", colorKey: "stone" },
] as const;

const ONE_DECIMAL = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/**
 * A piece standing on the opening plate. The legend under the plate names it, so its cut-out (`src`,
 * rendered and present under public/) needs no alternative text of its own.
 */
export interface PlatePiece {
  slug: string;
  name: string;
  colorName: string;
  maker: string;
  origin: string | null;
  src: string;
}

export interface StudioFigure {
  value: number;
  label: string;
  /** One line under the figure that puts it in proportion. */
  detail: string;
}

export interface StudioMaker {
  slug: string;
  name: string;
  /** "Kyoto, Japan". */
  origin: string | null;
  description: string;
  productCount: number;
  /** The shop filtered to this maker. */
  href: string;
  /** One of their pieces with a rendered cut-out (`src`), to stand beside the name. */
  piece: { name: string; src: string } | null;
}

export interface StudioData {
  plate: PlatePiece[];
  figures: StudioFigure[];
  makers: StudioMaker[];
}

interface Catalogue {
  brands: BrandDTO[];
  products: ProductCardDTO[];
}

/**
 * Every visible product and every maker, through the catalogue's cached reads. Without them the page
 * still stands on its words: the figures, the plate and the makers step aside.
 */
async function readCatalogue(): Promise<Catalogue> {
  try {
    const [brands, slugs] = await Promise.all([getBrands(), getAllProductSlugs()]);
    return { brands, products: await getProductCardsBySlugs(slugs) };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[about] The studio page could not read the catalogue; it is shown without its figures.", error);
    return { brands: [], products: [] };
  }
}

/** "Kyoto, Japan" is in Japan. Origins are written "City, Country". */
function countryOf(origin: string | null): string | null {
  return origin?.split(",").at(-1)?.trim() || null;
}

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function buildFigures({ brands, products }: Catalogue): StudioFigure[] {
  if (products.length === 0) return [];
  const makers = brands.filter((brand) => brand.productCount > 0);
  const categories = new Set(products.map((product) => product.category.slug)).size;
  const countries = new Set(makers.map((brand) => countryOf(brand.origin)).filter(Boolean)).size;
  const colourways = products.reduce((sum, product) => sum + product.colors.length, 0);

  const figures: StudioFigure[] = [
    { value: products.length, label: "Pieces in the shop", detail: `Across ${countLabel(categories, "category", "categories")}` },
    { value: makers.length, label: "Makers", detail: `Working in ${countLabel(countries, "country", "countries")}` },
    {
      value: colourways,
      label: "Colourways",
      detail: `${ONE_DECIMAL.format(colourways / products.length)} for each piece, on average`,
    },
  ];
  return figures.filter((figure) => figure.value > 0);
}

/** The front view of the product in this colour, if it has been rendered. */
function cutoutOf(product: ProductCardDTO, colorKey: string): string | null {
  const src = productImagePath(product.slug, colorKey, "hero");
  return publicFileExists(src) ? src : null;
}

function buildPlate({ brands, products }: Catalogue): PlatePiece[] {
  return PLATE_PIECES.flatMap(({ slug, colorKey }) => {
    const product = products.find((candidate) => candidate.slug === slug);
    const src = product ? cutoutOf(product, colorKey) : null;
    if (!product || !src) return [];
    return [
      {
        slug,
        name: product.name,
        colorName: product.colors.find((color) => color.colorKey === colorKey)?.colorName ?? colorKey,
        maker: product.brand.name,
        origin: brands.find((brand) => brand.slug === product.brand.slug)?.origin ?? null,
        src,
      },
    ];
  });
}

/** The maker's first piece, in its first colour, that has a rendered cut-out. */
function leadPiece(brand: BrandDTO, products: readonly ProductCardDTO[]): StudioMaker["piece"] {
  for (const product of products) {
    if (product.brand.slug !== brand.slug) continue;
    const colorKey = product.colors[0]?.colorKey;
    const src = colorKey ? cutoutOf(product, colorKey) : null;
    if (src) return { name: product.name, src };
  }
  return null;
}

function buildMakers({ brands, products }: Catalogue): StudioMaker[] {
  return brands
    .filter((brand) => brand.productCount > 0)
    .map((brand) => ({
      slug: brand.slug,
      name: brand.name,
      origin: brand.origin,
      description: brand.description,
      productCount: brand.productCount,
      href: `${routes.shop()}${listingSearchParams({ brands: [brand.slug] })}`,
      piece: leadPiece(brand, products),
    }));
}

/** What the studio page reads from the shop: the opening plate, the figures and the makers. */
export async function loadStudioData(): Promise<StudioData> {
  const catalogue = await readCatalogue();
  return { plate: buildPlate(catalogue), figures: buildFigures(catalogue), makers: buildMakers(catalogue) };
}
