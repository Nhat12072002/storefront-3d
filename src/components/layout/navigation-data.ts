import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { EDITORIAL_IMAGES, type EditorialImageId } from "@/config/editorial-images";
import { categoryImageId, collectionImageId } from "@/config/navigation";
import { CacheTags } from "@/server/cache-tags";
import { getBestSellers, getBrands, getCategories, getCollections, listProducts } from "@/server/catalog";
import type { BrandDTO, CategoryDTO, CollectionDTO } from "@/types/catalog";

import { toNavProduct } from "./nav-product";
import type { NavBrand, NavCategory, NavCollection, NavigationData, NavPicture } from "./navigation-types";

const PRODUCTS_PER_CATEGORY = 3;
const POPULAR_PRODUCT_COUNT = 4;

function isEditorialImageId(id: string): id is EditorialImageId {
  return Object.hasOwn(EDITORIAL_IMAGES, id);
}

function toPicture(id: string): NavPicture | null {
  if (!isEditorialImageId(id)) return null;
  const image = EDITORIAL_IMAGES[id];
  return { src: image.src, alt: image.alt, width: image.width, height: image.height, ground: image.scene.ground };
}

async function toNavCategory(category: CategoryDTO): Promise<NavCategory> {
  const { items } = await listProducts({
    category: category.slug,
    sort: "best-selling",
    pageSize: PRODUCTS_PER_CATEGORY,
  });
  return {
    slug: category.slug,
    name: category.name,
    description: category.description,
    productCount: category.productCount,
    picture: toPicture(categoryImageId(category.slug)),
    products: items.map(toNavProduct),
  };
}

async function toNavBrand(brand: BrandDTO): Promise<NavBrand> {
  const { items } = await listProducts({ brands: [brand.slug], sort: "best-selling", pageSize: 1 });
  const [flagship] = items;
  return {
    slug: brand.slug,
    name: brand.name,
    origin: brand.origin,
    description: brand.description,
    productCount: brand.productCount,
    flagship: flagship ? toNavProduct(flagship) : null,
  };
}

function toNavCollection(collection: CollectionDTO): NavCollection {
  return {
    slug: collection.slug,
    name: collection.name,
    description: collection.description,
    productCount: collection.productCount,
    isFeatured: collection.isFeatured,
    picture: toPicture(collectionImageId(collection.slug)),
  };
}

/**
 * Everything the header menus, the mobile sheet and the search overlay show, in one cached read.
 * Shared catalog data, so it belongs to the static shell of every store page; it refreshes with the
 * catalog tags (a product, category, brand or collection change).
 */
export async function getNavigationData(): Promise<NavigationData> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products, CacheTags.categories, CacheTags.brands, CacheTags.collections);

  const [categories, brands, collections, popular] = await Promise.all([
    getCategories(),
    getBrands(),
    getCollections(),
    getBestSellers(POPULAR_PRODUCT_COUNT),
  ]);
  const shownCategories = categories.filter((category) => category.parentSlug === null && category.productCount > 0);
  const shownBrands = brands.filter((brand) => brand.productCount > 0);
  const [navCategories, navBrands] = await Promise.all([
    Promise.all(shownCategories.map(toNavCategory)),
    Promise.all(shownBrands.map(toNavBrand)),
  ]);

  return {
    categories: navCategories,
    collections: collections.filter((collection) => collection.productCount > 0).map(toNavCollection),
    brands: navBrands,
    popularProducts: popular.map(toNavProduct),
  };
}
