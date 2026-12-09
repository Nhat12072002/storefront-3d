import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";

import { POLICY_SLUGS, routes } from "@/config/routes";
import { SITE_URL } from "@/config/store";
import { POLICY_META } from "@/content/policies";
import { CacheTags } from "@/server/cache-tags";
import { getAllProductSlugs, getCategories, getCollections } from "@/server/catalog";

type SitemapEntry = MetadataRoute.Sitemap[number];

/** The help and studio pages: written by hand, so they change less often than the catalogue. */
const CONTENT_PAGES: ReadonlyArray<Pick<SitemapEntry, "changeFrequency" | "priority"> & { path: string }> = [
  { path: routes.about(), changeFrequency: "monthly", priority: 0.6 },
  { path: routes.faq(), changeFrequency: "monthly", priority: 0.5 },
  { path: routes.contact(), changeFrequency: "yearly", priority: 0.4 },
  { path: routes.trackOrder(), changeFrequency: "yearly", priority: 0.3 },
];

/** An absolute URL for the sitemap, which search engines read without a base. */
function absolute(path: string): string {
  return `${SITE_URL}${path}`;
}

/**
 * Every page a search engine should know: the home page, the shop, each category, collection and
 * product with something to show, the studio and help pages, and the policies. Private and
 * per-visitor pages (account, cart, checkout, search) stay out, as robots.txt asks. Prerendered and
 * regenerated with the catalogue's reads.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.products, CacheTags.categories, CacheTags.collections);

  const [productSlugs, categories, collections] = await Promise.all([
    getAllProductSlugs(),
    getCategories(),
    getCollections(),
  ]);

  return [
    { url: absolute(routes.home()), changeFrequency: "daily", priority: 1 },
    { url: absolute(routes.shop()), changeFrequency: "daily", priority: 0.9 },
    ...categories
      .filter((category) => category.productCount > 0)
      .map((category): SitemapEntry => ({
        url: absolute(routes.category(category.slug)),
        changeFrequency: "weekly",
        priority: 0.8,
      })),
    ...collections
      .filter((collection) => collection.productCount > 0)
      .map((collection): SitemapEntry => ({
        url: absolute(routes.collection(collection.slug)),
        changeFrequency: "weekly",
        priority: 0.7,
      })),
    ...productSlugs.map(
      (slug): SitemapEntry => ({ url: absolute(routes.product(slug)), changeFrequency: "weekly", priority: 0.8 }),
    ),
    ...CONTENT_PAGES.map(({ path, ...entry }): SitemapEntry => ({ url: absolute(path), ...entry })),
    ...POLICY_SLUGS.map(
      (slug): SitemapEntry => ({
        url: absolute(routes.policy(slug)),
        lastModified: POLICY_META[slug].lastUpdated,
        changeFrequency: "yearly",
        priority: 0.3,
      }),
    ),
  ];
}
