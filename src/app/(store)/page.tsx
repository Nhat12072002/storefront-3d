import type { Metadata } from "next";

import { contentMetadata } from "@/components/content/content-metadata";
import { CollectionLineups } from "@/components/home/collections/collection-lineups";
import { CraftDetail } from "@/components/home/craft/craft-detail";
import { HomeHero } from "@/components/home/hero/home-hero";
import { BestSellersSection, FeaturedProductsSection } from "@/components/home/rails/home-rails";
import { CategoryIndex } from "@/components/home/range/category-index";
import { PageTransition } from "@/components/motion/page-transition";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";

const TITLE = `${STORE.name} - ${STORE.tagline}`;

/** The store's card as its picture (contentMetadata's default), and the title without the template. */
export const metadata: Metadata = {
  ...contentMetadata({ title: TITLE, description: STORE.description, path: routes.home() }),
  title: { absolute: TITLE },
};

/**
 * The home page: one sheet that reads from the flagship to the range, the best sellers, the
 * collections, a close look at one product and the studio's current picks. Sections are numbered
 * in reading order.
 */
export default function HomePage() {
  return (
    <PageTransition>
      <HomeHero />
      <CategoryIndex />
      <BestSellersSection index={2} />
      <CollectionLineups index={3} />
      <CraftDetail index={4} />
      <FeaturedProductsSection index={5} />
    </PageTransition>
  );
}
