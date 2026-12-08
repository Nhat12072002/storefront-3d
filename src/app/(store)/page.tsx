import type { Metadata } from "next";

import { CollectionLineups } from "@/components/home/collections/collection-lineups";
import { CraftDetail } from "@/components/home/craft/craft-detail";
import { HomeHero } from "@/components/home/hero/home-hero";
import { BestSellersSection, FeaturedProductsSection } from "@/components/home/rails/home-rails";
import { CategoryIndex } from "@/components/home/range/category-index";
import { PageTransition } from "@/components/motion/page-transition";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-link";
import { editorialImage } from "@/config/editorial-images";
import { routes } from "@/config/routes";
import { STORE } from "@/config/store";

const TITLE = `${STORE.name} - ${STORE.tagline}`;
const SOCIAL_IMAGE = editorialImage("og-base");

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: STORE.description,
  alternates: { canonical: routes.home() },
  openGraph: {
    title: TITLE,
    description: STORE.description,
    url: routes.home(),
    images: [{ url: SOCIAL_IMAGE.src, width: SOCIAL_IMAGE.width, height: SOCIAL_IMAGE.height, alt: SOCIAL_IMAGE.alt }],
  },
};

/**
 * The home page: one sheet that reads from the flagship to the range, the best sellers, the
 * collections, a close look at one product and the studio's current picks. Sections are numbered
 * in reading order.
 */
export default function HomePage() {
  return (
    <PageTransition>
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <HomeHero />
        <CategoryIndex />
        <BestSellersSection index={2} />
        <CollectionLineups index={3} />
        <CraftDetail index={4} />
        <FeaturedProductsSection index={5} />
      </main>
    </PageTransition>
  );
}
